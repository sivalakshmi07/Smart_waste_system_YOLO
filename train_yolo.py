from ultralytics import YOLO

# Load a model
model = YOLO('yolov8n-cls.pt')  # load a pretrained model (recommended for training)

# Train the model
# We use 1 epoch to make it fast for this setup phase. For better accuracy, increase epochs later.
results = model.train(data='c:/Users/hp/OneDrive/Apps/Desktop/smart_waste_system/dataset', epochs=1, imgsz=128)

print("Training completed. The best model weights should be located in 'runs/classify/train/weights/best.pt'")
