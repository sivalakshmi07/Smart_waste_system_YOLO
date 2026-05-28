from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import DriverProfile, WasteRequest, Payment

User = get_user_model()

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'phone', 'role', 'password', 'otp_verified']
        extra_kwargs = {'password': {'write_only': True}}

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password'],
            phone=validated_data.get('phone', ''),
            role=validated_data.get('role', 'USER')
        )
        return user

class DriverProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = DriverProfile
        fields = ['license_image', 'vehicle_number']

class WasteRequestSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='user.username', read_only=True)
    customer_phone = serializers.CharField(source='user.phone', read_only=True)
    driver_name = serializers.CharField(source='assigned_driver.username', read_only=True)
    driver_phone = serializers.CharField(source='assigned_driver.phone', read_only=True)
    driver_email = serializers.CharField(source='assigned_driver.email', read_only=True)
    driver_vehicle = serializers.CharField(source='assigned_driver.driver_profile.vehicle_number', read_only=True)

    class Meta:
        model = WasteRequest
        fields = '__all__'
        read_only_fields = ['user', 'status', 'assigned_driver']

class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = '__all__'
