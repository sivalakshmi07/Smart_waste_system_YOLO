from rest_framework import status, views
from rest_framework.response import Response
from django.contrib.auth import get_user_model
from django.core.mail import send_mail
from django.conf import settings
from rest_framework_simplejwt.tokens import RefreshToken
from .serializers import UserSerializer
import random

User = get_user_model()

class RegisterView(views.APIView):
    def post(self, request):
        serializer = UserSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            # Generate OTP
            otp = str(random.randint(100000, 999999))
            user.otp = otp
            user.save()
            
            # Send OTP via Email
            try:
                send_mail(
                    'Your OTP for Smart Waste System',
                    f'Your OTP is {otp}. Please use this to verify your account.',
                    settings.DEFAULT_FROM_EMAIL,
                    [user.email],
                    fail_silently=False,
                )
            except Exception as e:
                return Response({"error": "Failed to send OTP email.", "details": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
                
            return Response({
                "message": "User registered successfully. Please verify OTP sent to your email.",
                "user_id": user.id
            }, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class VerifyOTPView(views.APIView):
    def post(self, request):
        user_id = request.data.get('user_id')
        otp = request.data.get('otp')
        try:
            user = User.objects.get(id=user_id)
            if user.otp == otp:
                user.otp_verified = True
                user.otp = None  # Clear OTP after verification
                user.save()
                
                # Generate JWT Tokens
                refresh = RefreshToken.for_user(user)
                return Response({
                    "message": "OTP verified successfully.",
                    "refresh": str(refresh),
                    "access": str(refresh.access_token),
                }, status=status.HTTP_200_OK)
            else:
                return Response({"error": "Invalid OTP."}, status=status.HTTP_400_BAD_REQUEST)
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=status.HTTP_404_NOT_FOUND)

import os
from ultralytics import YOLO
from django.core.files.storage import FileSystemStorage

# Load YOLO model
MODEL_PATH = os.path.join(settings.BASE_DIR.parent, 'runs', 'classify', 'train', 'weights', 'best.pt')
try:
    waste_model = YOLO(MODEL_PATH)
except Exception as e:
    waste_model = None
    print(f"Failed to load YOLO model: {e}")

class DetectWasteView(views.APIView):
    def post(self, request):
        if not waste_model:
            return Response({"error": "Model not loaded."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            
        if 'image' not in request.FILES:
            return Response({"error": "No image provided."}, status=status.HTTP_400_BAD_REQUEST)
            
        image = request.FILES['image']
        fs = FileSystemStorage()
        filename = fs.save(image.name, image)
        file_path = fs.path(filename)
        
        # Run inference
        results = waste_model(file_path)
        probs = results[0].probs
        class_id = probs.top1
        class_name = results[0].names[class_id]
        
        disposal_methods = {
            'cardboard': 'Recycling Unit',
            'glass': 'Recycling Unit',
            'metal': 'Recycling Unit',
            'paper': 'Recycling Unit',
            'plastic': 'Recycling Unit',
            'trash': 'General Waste Bin'
        }
        
        suggested_disposal = disposal_methods.get(class_name.lower(), 'General Waste')
        
        return Response({
            "waste_type": class_name,
            "disposal_method": suggested_disposal,
            "image_url": fs.url(filename)
        }, status=status.HTTP_200_OK)

from rest_framework.permissions import IsAuthenticated
import razorpay
from .models import WasteRequest, Payment
from .serializers import WasteRequestSerializer, PaymentSerializer

class WasteRequestListCreateView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        if request.user.role == 'DRIVER':
            requests = WasteRequest.objects.filter(status='PENDING')
        elif request.user.role == 'ADMIN':
            requests = WasteRequest.objects.all()
        else:
            requests = WasteRequest.objects.filter(user=request.user)
        serializer = WasteRequestSerializer(requests, many=True)
        return Response(serializer.data)
        
    def post(self, request):
        serializer = WasteRequestSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(user=request.user)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

# Initialize Razorpay Client
razorpay_client = razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))

class CreateRazorpayOrderView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self, request):
        request_id = request.data.get('request_id')
        amount = 500  # Rs 500 fixed amount for waste pickup
        
        try:
            waste_request = WasteRequest.objects.get(id=request_id)
        except WasteRequest.DoesNotExist:
            return Response({"error": "Waste request not found."}, status=status.HTTP_404_NOT_FOUND)
            
        # Create Razorpay Order
        razorpay_order = razorpay_client.order.create(dict(amount=amount*100, currency='INR', payment_capture='0'))
        
        # Save to DB
        payment = Payment.objects.create(
            user=request.user,
            request=waste_request,
            amount=amount,
            transaction_id=razorpay_order['id'],
            payment_status='PENDING'
        )
        
        return Response({
            'razorpay_order_id': razorpay_order['id'],
            'razorpay_merchant_key': settings.RAZORPAY_KEY_ID,
            'razorpay_amount': amount,
            'currency': 'INR',
            'payment_id': payment.id
        }, status=status.HTTP_201_CREATED)

class VerifyRazorpayPaymentView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self, request):
        payment_id = request.data.get('razorpay_payment_id')
        order_id = request.data.get('razorpay_order_id')
        signature = request.data.get('razorpay_signature')
        db_payment_id = request.data.get('db_payment_id')
        
        try:
            payment = Payment.objects.get(id=db_payment_id)
        except Payment.DoesNotExist:
            return Response({"error": "Payment record not found."}, status=status.HTTP_404_NOT_FOUND)
            
        # Verify Signature
        try:
            razorpay_client.utility.verify_payment_signature({
                'razorpay_order_id': order_id,
                'razorpay_payment_id': payment_id,
                'razorpay_signature': signature
            })
            payment.payment_status = 'SUCCESS'
            payment.save()
            return Response({"message": "Payment successful"}, status=status.HTTP_200_OK)
        except razorpay.errors.SignatureVerificationError:
            payment.payment_status = 'FAILED'
            payment.save()
            return Response({"error": "Payment verification failed"}, status=status.HTTP_400_BAD_REQUEST)


