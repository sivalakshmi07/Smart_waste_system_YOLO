from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .views import (
    RegisterView, VerifyOTPView, DetectWasteView,
    WasteRequestListCreateView, CreateRazorpayOrderView, VerifyRazorpayPaymentView
)

urlpatterns = [
    path('auth/register/', RegisterView.as_view(), name='register'),
    path('auth/verify-otp/', VerifyOTPView.as_view(), name='verify_otp'),
    path('auth/login/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('detect-waste/', DetectWasteView.as_view(), name='detect_waste'),
    path('requests/', WasteRequestListCreateView.as_view(), name='waste_requests'),
    path('payment/create-order/', CreateRazorpayOrderView.as_view(), name='create_order'),
    path('payment/verify/', VerifyRazorpayPaymentView.as_view(), name='verify_payment'),
]
