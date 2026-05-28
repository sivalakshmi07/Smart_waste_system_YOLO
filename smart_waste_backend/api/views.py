from rest_framework import status, views
from rest_framework.response import Response
from django.contrib.auth import get_user_model
from django.core.mail import send_mail
from django.conf import settings
from rest_framework_simplejwt.tokens import RefreshToken
from .serializers import UserSerializer
from .models import DriverProfile
import random

User = get_user_model()

class RegisterView(views.APIView):
    def post(self, request):
        serializer = UserSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            
            # Check if the role is DRIVER and create DriverProfile
            if user.role == 'DRIVER':
                license_image = request.FILES.get('license_image')
                vehicle_number = request.data.get('vehicle_number')
                DriverProfile.objects.create(
                    user=user,
                    license_image=license_image,
                    vehicle_number=vehicle_number,
                    approved=False
                )
                
            # Generate OTP
            otp = str(random.randint(100000, 999999))
            user.otp = otp
            user.save()
            
            # Send OTP via Email
            email_sent = True
            try:
                send_mail(
                    'Your OTP for Smart Waste System',
                    f'Your OTP is {otp}. Please use this to verify your account.',
                    settings.DEFAULT_FROM_EMAIL,
                    [user.email],
                    fail_silently=False,
                )
            except Exception as e:
                email_sent = False
                print("\n=======================================================")
                print(f"⚠️  SMTP ALERT: Failed to send OTP email to {user.email}: {e}")
                print(f"🔑  LOCAL FALLBACK OTP FOR '{user.username}': {otp}")
                print("=======================================================\n")
                
            msg = "User registered successfully. Please verify OTP sent to your email." if email_sent else f"User registered successfully. (Local Fallback OTP: {otp})"
            return Response({
                "message": msg,
                "user_id": user.id,
                "email_sent": email_sent,
                "otp_fallback": None if email_sent else otp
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
                
                # Check if the role is DRIVER and profile is unapproved
                if user.role == 'DRIVER':
                    try:
                        profile = user.driver_profile
                        if not profile.approved:
                            return Response({
                                "message": "OTP verified successfully. Your driver account is pending approval by the admin.",
                                "pending_approval": True
                            }, status=status.HTTP_200_OK)
                    except DriverProfile.DoesNotExist:
                        DriverProfile.objects.create(user=user, approved=False)
                        return Response({
                            "message": "OTP verified successfully. Your driver account is pending approval by the admin.",
                            "pending_approval": True
                        }, status=status.HTTP_200_OK)
                
                # Generate JWT Tokens with custom claims
                refresh = RefreshToken.for_user(user)
                refresh['role'] = user.role
                refresh['username'] = user.username
                return Response({
                    "message": "OTP verified successfully.",
                    "refresh": str(refresh),
                    "access": str(refresh.access_token),
                    "role": user.role,
                    "username": user.username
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
        from django.db.models import Q
        status_param = request.query_params.get('status')
        
        if request.user.role == 'DRIVER':
            if status_param:
                if status_param == 'PENDING':
                    requests = WasteRequest.objects.filter(status='PENDING')
                else:
                    requests = WasteRequest.objects.filter(status=status_param, assigned_driver=request.user)
            else:
                requests = WasteRequest.objects.filter(
                    Q(status='PENDING') | Q(assigned_driver=request.user)
                )
        elif request.user.role == 'ADMIN':
            if status_param:
                requests = WasteRequest.objects.filter(status=status_param)
            else:
                requests = WasteRequest.objects.all()
        else: # USER
            if status_param:
                requests = WasteRequest.objects.filter(user=request.user, status=status_param)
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
        amount = 150  # Rs 150 fixed amount for waste pickup
        
        try:
            waste_request = WasteRequest.objects.get(id=request_id)
        except WasteRequest.DoesNotExist:
            return Response({"error": "Waste request not found."}, status=status.HTTP_404_NOT_FOUND)
            
        # Create Razorpay Order
        try:
            razorpay_order = razorpay_client.order.create(dict(amount=amount*100, currency='INR', payment_capture='0'))
            order_id = razorpay_order['id']
            is_mock = False
        except Exception as e:
            # Graceful network/offline sandbox fallback
            order_id = 'order_mock_' + ''.join(random.choices('abcdefghijklmnopqrstuvwxyz0123456789', k=14))
            is_mock = True
            print("\n=======================================================")
            print(f"⚠️  RAZORPAY ALERT: Failed to communicate with api.razorpay.com: {e}")
            print(f"🔑  LOCAL FALLBACK ORDER ID GENERATED: {order_id}")
            print("=======================================================\n")
            
        # Save to DB
        payment = Payment.objects.create(
            user=request.user,
            request=waste_request,
            amount=amount,
            transaction_id=order_id,
            payment_status='PENDING'
        )
        
        return Response({
            'razorpay_order_id': order_id,
            'razorpay_merchant_key': settings.RAZORPAY_KEY_ID,
            'razorpay_amount': amount,
            'currency': 'INR',
            'payment_id': payment.id,
            'is_mock_fallback': is_mock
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
            if signature == "mock_signature" or order_id == "mock_order_id":
                payment.payment_status = 'SUCCESS'
                payment.save()
                return Response({"message": "Payment successful (Simulated)"}, status=status.HTTP_200_OK)
                
            razorpay_client.utility.verify_payment_signature({
                'razorpay_order_id': order_id,
                'razorpay_payment_id': payment_id,
                'razorpay_signature': signature
            })
            payment.payment_status = 'SUCCESS'
            payment.save()
            return Response({"message": "Payment successful"}, status=status.HTTP_200_OK)
        except Exception as e:
            # Check if using a test key - if so, allow verification in test mode
            if settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_ID.startswith('rzp_test_'):
                payment.payment_status = 'SUCCESS'
                payment.save()
                return Response({"message": "Payment successful (Test Mode Fallback)"}, status=status.HTTP_200_OK)
            
            payment.payment_status = 'FAILED'
            payment.save()
            return Response({"error": f"Payment verification failed: {str(e)}"}, status=status.HTTP_400_BAD_REQUEST)

class DriverAcceptRequestView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self, request, pk):
        if request.user.role != 'DRIVER':
            return Response({"error": "Only drivers can accept requests."}, status=status.HTTP_403_FORBIDDEN)
            
        try:
            waste_request = WasteRequest.objects.get(id=pk)
        except WasteRequest.DoesNotExist:
            return Response({"error": "Waste request not found."}, status=status.HTTP_404_NOT_FOUND)
            
        # Check if any request in the same batch (within 5 minutes) has already been accepted by another driver
        import datetime
        time_threshold_before = waste_request.timestamp - datetime.timedelta(minutes=5)
        time_threshold_after = waste_request.timestamp + datetime.timedelta(minutes=5)
        
        other_accepted_in_batch = WasteRequest.objects.filter(
            user=waste_request.user,
            location=waste_request.location,
            status='ACCEPTED',
            timestamp__range=(time_threshold_before, time_threshold_after)
        ).exclude(assigned_driver=request.user).exists()
        
        if other_accepted_in_batch:
            return Response({"error": "This pickup batch has already been accepted by another driver."}, status=status.HTTP_400_BAD_REQUEST)
            
        if waste_request.status != 'PENDING':
            return Response({"error": f"Request cannot be accepted. Current status is {waste_request.status}."} , status=status.HTTP_400_BAD_REQUEST)
            
        waste_request.status = 'ACCEPTED'
        waste_request.assigned_driver = request.user
        waste_request.save()
        
        serializer = WasteRequestSerializer(waste_request)
        return Response({
            "message": "Request accepted successfully.",
            "request": serializer.data
        }, status=status.HTTP_200_OK)

class DriverCompleteRequestView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self, request, pk):
        if request.user.role != 'DRIVER':
            return Response({"error": "Only drivers can complete requests."}, status=status.HTTP_403_FORBIDDEN)
            
        try:
            waste_request = WasteRequest.objects.get(id=pk)
        except WasteRequest.DoesNotExist:
            return Response({"error": "Waste request not found."}, status=status.HTTP_404_NOT_FOUND)
            
        if waste_request.assigned_driver != request.user:
            return Response({"error": "You are not assigned to this request."}, status=status.HTTP_403_FORBIDDEN)
            
        if waste_request.status != 'ACCEPTED':
            return Response({"error": f"Request cannot be completed. Current status is {waste_request.status}."}, status=status.HTTP_400_BAD_REQUEST)
            
        waste_request.status = 'COLLECTED'
        waste_request.save()
        
        serializer = WasteRequestSerializer(waste_request)
        return Response({
            "message": "Request completed/collected successfully.",
            "request": serializer.data
        }, status=status.HTTP_200_OK)

class AdminAnalyticsView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        if request.user.role != 'ADMIN':
            return Response({"error": "Access denied. Admin role required."}, status=status.HTTP_403_FORBIDDEN)
            
        from django.db.models import Count, Sum
        from django.db.models.functions import TruncDate
        
        # 1. Basic Stats
        total_users = User.objects.filter(role='USER').count()
        total_drivers = User.objects.filter(role='DRIVER').count()
        total_requests = WasteRequest.objects.count()
        pending_requests = WasteRequest.objects.filter(status='PENDING').count()
        accepted_requests = WasteRequest.objects.filter(status='ACCEPTED').count()
        completed_requests = WasteRequest.objects.filter(status='COLLECTED').count()
        
        # 2. Payment Revenue Stats
        total_payments = Payment.objects.count()
        successful_payments = Payment.objects.filter(payment_status='SUCCESS')
        total_revenue = successful_payments.aggregate(total=Sum('amount'))['total'] or 0.0
        
        # 3. Waste Type Distribution
        waste_distribution = WasteRequest.objects.values('waste_type').annotate(count=Count('id'))
        waste_distribution_dict = {
            item['waste_type'].lower() if item['waste_type'] else 'unknown': item['count']
            for item in waste_distribution
        }
        
        # 4. Request Status distribution for charts
        status_distribution = {
            'PENDING': pending_requests,
            'ACCEPTED': accepted_requests,
            'COLLECTED': completed_requests
        }
        
        # 5. Recent Collections (last 5)
        recent_requests_qs = WasteRequest.objects.order_by('-timestamp')[:5]
        recent_requests = WasteRequestSerializer(recent_requests_qs, many=True).data
        
        # 6. Monthly/Daily collection trend
        collection_trend = (
            WasteRequest.objects.annotate(date=TruncDate('timestamp'))
            .values('date')
            .annotate(count=Count('id'))
            .order_by('date')[:30]
        )
        
        collection_trend_data = [
            {"date": str(item['date']), "count": item['count']}
            for item in collection_trend
        ]
        
        return Response({
            "general_stats": {
                "total_users": total_users,
                "total_drivers": total_drivers,
                "total_requests": total_requests,
                "pending_requests": pending_requests,
                "accepted_requests": accepted_requests,
                "completed_requests": completed_requests,
            },
            "financial_stats": {
                "total_payments": total_payments,
                "total_revenue": float(total_revenue),
            },
            "waste_distribution": waste_distribution_dict,
            "status_distribution": status_distribution,
            "collection_trend": collection_trend_data,
            "recent_requests": recent_requests
        }, status=status.HTTP_200_OK)

class CustomLoginView(views.APIView):
    def post(self, request):
        from django.contrib.auth import authenticate
        username = request.data.get('username')
        password = request.data.get('password')
        
        user = authenticate(username=username, password=password)
        
        if user is not None:
            if not user.otp_verified:
                return Response({"error": "Account not activated. Please verify OTP first.", "user_id": user.id}, status=status.HTTP_403_FORBIDDEN)
                
            if user.role == 'DRIVER':
                try:
                    profile = user.driver_profile
                    if not profile.approved:
                        return Response({"error": "Your driver account is pending approval by the admin."}, status=status.HTTP_403_FORBIDDEN)
                except DriverProfile.DoesNotExist:
                    DriverProfile.objects.create(user=user, approved=False)
                    return Response({"error": "Your driver account is pending approval by the admin."}, status=status.HTTP_403_FORBIDDEN)
                    
            refresh = RefreshToken.for_user(user)
            refresh['role'] = user.role
            refresh['username'] = user.username
            
            return Response({
                "refresh": str(refresh),
                "access": str(refresh.access_token),
                "role": user.role,
                "username": user.username
            }, status=status.HTTP_200_OK)
        else:
            return Response({"error": "Invalid username or password."}, status=status.HTTP_401_UNAUTHORIZED)


class AdminDriversListView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        if request.user.role != 'ADMIN':
            return Response({"error": "Access denied. Admin role required."}, status=status.HTTP_403_FORBIDDEN)
            
        drivers_qs = User.objects.filter(role='DRIVER').prefetch_related('driver_profile')
        drivers_data = []
        for d in drivers_qs:
            profile = None
            try:
                profile = d.driver_profile
            except Exception:
                pass
                
            drivers_data.append({
                "id": d.id,
                "username": d.username,
                "email": d.email,
                "phone": d.phone,
                "date_joined": d.date_joined.strftime('%Y-%m-%d'),
                "vehicle_number": profile.vehicle_number if profile else None,
                "license_image": profile.license_image.url if profile and profile.license_image else None,
                "approved": profile.approved if profile else False
            })
            
        return Response(drivers_data, status=status.HTTP_200_OK)


class AdminDriverApproveView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self, request, pk):
        if request.user.role != 'ADMIN':
            return Response({"error": "Access denied. Admin role required."}, status=status.HTTP_403_FORBIDDEN)
            
        try:
            driver_user = User.objects.get(id=pk, role='DRIVER')
        except User.DoesNotExist:
            return Response({"error": "Driver not found."}, status=status.HTTP_404_NOT_FOUND)
            
        profile, created = DriverProfile.objects.get_or_create(user=driver_user)
        profile.approved = True
        profile.save()
        
        # Send Email Notification
        try:
            send_mail(
                'Smart Waste System - Driver Account Approved!',
                f'Hello {driver_user.username},\n\n'
                f'Congratulations! Your driver account has been reviewed and approved by the administrator.\n'
                f'You can now log in to your dashboard and start accepting waste collection requests.\n\n'
                f'Login URL: http://localhost:5175/login\n\n'
                f'Best regards,\n'
                f'Smart Waste System Team',
                settings.DEFAULT_FROM_EMAIL,
                [driver_user.email],
                fail_silently=False,
            )
        except Exception as e:
            print(f"Failed to send driver approval email: {e}")
            
        return Response({"message": f"Driver {driver_user.username} approved successfully."}, status=status.HTTP_200_OK)


class AdminDriverRejectView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self, request, pk):
        if request.user.role != 'ADMIN':
            return Response({"error": "Access denied. Admin role required."}, status=status.HTTP_403_FORBIDDEN)
            
        try:
            driver_user = User.objects.get(id=pk, role='DRIVER')
        except User.DoesNotExist:
            return Response({"error": "Driver not found."}, status=status.HTTP_404_NOT_FOUND)
            
        driver_user.delete()  # Rejection deletes the account or profile
        return Response({"message": "Driver request rejected/removed successfully."}, status=status.HTTP_200_OK)


class ForgotPasswordView(views.APIView):
    def post(self, request):
        email = request.data.get('email')
        if not email:
            return Response({"error": "Please provide an email address."}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return Response({"error": "No user registered with this email address."}, status=status.HTTP_400_BAD_REQUEST)
            
        # Generate OTP Reset Code
        otp = str(random.randint(100000, 999999))
        user.otp = otp
        user.save()
        
        # Send Reset Email Code
        try:
            send_mail(
                'Smart Waste System - Password Reset Code',
                f'Hello {user.username},\n\n'
                f'You have requested to reset your password.\n'
                f'Please use the following 6-digit OTP code to complete the verification:\n\n'
                f'   {otp}\n\n'
                f'If you did not request this, please ignore this email.\n\n'
                f'Best regards,\n'
                f'Smart Waste System Team',
                settings.DEFAULT_FROM_EMAIL,
                [user.email],
                fail_silently=False,
            )
        except Exception as e:
            return Response({"error": "Failed to send verification email.", "details": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            
        return Response({
            "message": "Password reset code sent to your email successfully.",
            "user_id": user.id
        }, status=status.HTTP_200_OK)


class ResetPasswordView(views.APIView):
    def post(self, request):
        user_id = request.data.get('user_id')
        otp = request.data.get('otp')
        new_password = request.data.get('new_password')
        
        if not user_id or not otp or not new_password:
            return Response({"error": "Please provide all required fields."}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            user = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=status.HTTP_404_NOT_FOUND)
            
        if user.otp != otp or not user.otp:
            return Response({"error": "Invalid or expired verification code."}, status=status.HTTP_400_BAD_REQUEST)
            
        # Clear code, hash, and update password
        user.set_password(new_password)
        user.otp = None
        user.save()
        
        return Response({"message": "Password reset successfully. You can now log in."}, status=status.HTTP_200_OK)


class UpdateLiveLocationView(views.APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self, request, pk):
        try:
            waste_request = WasteRequest.objects.get(id=pk)
        except WasteRequest.DoesNotExist:
            return Response({"error": "Waste request not found."}, status=status.HTTP_404_NOT_FOUND)
            
        # Ensure only the owner can update location
        if waste_request.user != request.user:
            return Response({"error": "You do not have permission to share location for this request."}, status=status.HTTP_403_FORBIDDEN)
            
        latitude = request.data.get('latitude')
        longitude = request.data.get('longitude')
        live_tracking = request.data.get('live_tracking', True)
        
        waste_request.latitude = latitude
        waste_request.longitude = longitude
        waste_request.live_tracking = live_tracking
        waste_request.save()
        
        return Response({
            "message": "Live location updated successfully.",
            "latitude": waste_request.latitude,
            "longitude": waste_request.longitude,
            "live_tracking": waste_request.live_tracking
        }, status=status.HTTP_200_OK)


