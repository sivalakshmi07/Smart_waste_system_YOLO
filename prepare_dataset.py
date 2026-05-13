import zipfile
import os
import shutil
import random

zip_path = 'c:/Users/hp/OneDrive/Apps/Desktop/smart_waste_system/archive (16).zip'
extract_path = 'c:/Users/hp/OneDrive/Apps/Desktop/smart_waste_system/temp_dataset'
final_dataset_path = 'c:/Users/hp/OneDrive/Apps/Desktop/smart_waste_system/dataset'

# Extract zip
if not os.path.exists(extract_path):
    print("Extracting dataset...")
    with zipfile.ZipFile(zip_path, 'r') as z:
        z.extractall(extract_path)

# Find the actual images folder
# We noticed earlier it was "Garbage classification/Garbage classification/..."
base_img_path = None
for root, dirs, files in os.walk(extract_path):
    if 'cardboard' in dirs and 'glass' in dirs:
        base_img_path = root
        break

if not base_img_path:
    print("Could not find class folders.")
    exit(1)

classes = ['cardboard', 'glass', 'metal', 'paper', 'plastic', 'trash']

# Create final dataset structure
for split in ['train', 'val', 'test']:
    for cls in classes:
        os.makedirs(os.path.join(final_dataset_path, split, cls), exist_ok=True)

# Distribute files
split_ratios = {'train': 0.8, 'val': 0.1, 'test': 0.1}

for cls in classes:
    cls_path = os.path.join(base_img_path, cls)
    if not os.path.exists(cls_path):
        continue
    
    images = os.listdir(cls_path)
    # Filter only files, no dirs
    images = [img for img in images if os.path.isfile(os.path.join(cls_path, img))]
    random.shuffle(images)
    
    train_split = int(len(images) * split_ratios['train'])
    val_split = train_split + int(len(images) * split_ratios['val'])
    
    train_imgs = images[:train_split]
    val_imgs = images[train_split:val_split]
    test_imgs = images[val_split:]
    
    for img in train_imgs:
        shutil.copy(os.path.join(cls_path, img), os.path.join(final_dataset_path, 'train', cls, img))
    for img in val_imgs:
        shutil.copy(os.path.join(cls_path, img), os.path.join(final_dataset_path, 'val', cls, img))
    for img in test_imgs:
        shutil.copy(os.path.join(cls_path, img), os.path.join(final_dataset_path, 'test', cls, img))
        
    print(f"Class {cls}: {len(train_imgs)} train, {len(val_imgs)} val, {len(test_imgs)} test")

print("Dataset prepared successfully in 'dataset' folder!")
