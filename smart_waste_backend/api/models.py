from django.contrib.auth.models import AbstractUser
from django.db import models

class CustomUser(AbstractUser):
    ROLE_CHOICES = (
        ('USER', 'User'),
        ('DRIVER', 'Driver'),
        ('ADMIN', 'Admin'),
    )
    phone = models.CharField(max_length=15, blank=True, null=True)
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default='USER')
    otp = models.CharField(max_length=6, blank=True, null=True)
    otp_verified = models.BooleanField(default=False)

    def __str__(self):
        return self.username

class DriverProfile(models.Model):
    user = models.OneToOneField(CustomUser, on_delete=models.CASCADE, related_name='driver_profile')
    license_image = models.ImageField(upload_to='licenses/', null=True, blank=True)
    vehicle_number = models.CharField(max_length=50, null=True, blank=True)
    approved = models.BooleanField(default=False)

    def __str__(self):
        return f"Driver: {self.user.username}"

class WasteRequest(models.Model):
    STATUS_CHOICES = (
        ('PENDING', 'Pending'),
        ('ACCEPTED', 'Accepted'),
        ('COLLECTED', 'Collected'),
    )
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='waste_requests')
    image_path = models.ImageField(upload_to='waste_images/')
    waste_type = models.CharField(max_length=50, blank=True, null=True)
    disposal_method = models.CharField(max_length=100, blank=True, null=True)
    location = models.CharField(max_length=255)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    assigned_driver = models.ForeignKey(CustomUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='assigned_requests')
    timestamp = models.DateTimeField(auto_now_add=True)
    latitude = models.DecimalField(max_digits=12, decimal_places=9, null=True, blank=True)
    longitude = models.DecimalField(max_digits=12, decimal_places=9, null=True, blank=True)
    live_tracking = models.BooleanField(default=False)

    def __str__(self):
        return f"Request {self.id} - {self.waste_type} ({self.status})"

class Payment(models.Model):
    PAYMENT_STATUS_CHOICES = (
        ('PENDING', 'Pending'),
        ('SUCCESS', 'Success'),
        ('FAILED', 'Failed'),
    )
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='payments')
    request = models.ForeignKey(WasteRequest, on_delete=models.CASCADE, related_name='payment')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_status = models.CharField(max_length=20, choices=PAYMENT_STATUS_CHOICES, default='PENDING')
    transaction_id = models.CharField(max_length=100, blank=True, null=True)
    payment_date = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Payment {self.id} for Request {self.request.id}"
