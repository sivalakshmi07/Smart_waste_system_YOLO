from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    RegisterView, VerifyOTPView, DetectWasteView,
    WasteRequestListCreateView, CreateRazorpayOrderView, VerifyRazorpayPaymentView,
    DriverAcceptRequestView, DriverCompleteRequestView, AdminAnalyticsView,
    CustomLoginView, AdminDriversListView, AdminDriverApproveView, AdminDriverRejectView,
    ForgotPasswordView, ResetPasswordView, UpdateLiveLocationView
)

urlpatterns = [
    path('auth/register/', RegisterView.as_view(), name='register'),
    path('auth/verify-otp/', VerifyOTPView.as_view(), name='verify_otp'),
    path('auth/login/', CustomLoginView.as_view(), name='login'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('auth/forgot-password/', ForgotPasswordView.as_view(), name='forgot_password'),
    path('auth/reset-password/', ResetPasswordView.as_view(), name='reset_password'),
    path('detect-waste/', DetectWasteView.as_view(), name='detect_waste'),
    path('requests/', WasteRequestListCreateView.as_view(), name='waste_requests'),
    path('requests/<int:pk>/accept/', DriverAcceptRequestView.as_view(), name='driver_accept_request'),
    path('requests/<int:pk>/complete/', DriverCompleteRequestView.as_view(), name='driver_complete_request'),
    path('admin/analytics/', AdminAnalyticsView.as_view(), name='admin_analytics'),
    path('admin/drivers/', AdminDriversListView.as_view(), name='admin_drivers_list'),
    path('admin/drivers/<int:pk>/approve/', AdminDriverApproveView.as_view(), name='admin_driver_approve'),
    path('admin/drivers/<int:pk>/reject/', AdminDriverRejectView.as_view(), name='admin_driver_reject'),
    path('payment/create-order/', CreateRazorpayOrderView.as_view(), name='create_order'),
    path('payment/verify/', VerifyRazorpayPaymentView.as_view(), name='verify_payment'),
    path('requests/<int:pk>/update-location/', UpdateLiveLocationView.as_view(), name='update_live_location'),
]
