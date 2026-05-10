import os
os.environ["TF_USE_LEGACY_KERAS"] = "1"
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"
os.environ["CUDA_VISIBLE_DEVICES"] = "-1"

import tensorflow as tf
tf.get_logger().setLevel("ERROR")

import numpy as np
import cv2
import base64
from PIL import Image
from io import BytesIO
from datetime import datetime
from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from bson import ObjectId
from database import history_collection
from model import download_model
from weights import download_weights

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

CLASS_NAMES = [
    'Benign with Density=1',  'Malignant with Density=1',
    'Benign with Density=2',  'Malignant with Density=2',
    'Benign with Density=3',  'Malignant with Density=3',
    'Benign with Density=4',  'Malignant with Density=4'
]

def load_model():
    download_model()
    model = tf.keras.models.load_model("model/model.keras")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=0.00001),
        metrics=["accuracy"],
        loss=tf.keras.losses.CategoricalCrossentropy(label_smoothing=0.1)
    )
    download_weights()
    model.load_weights("weights/modeldense1.keras")
    return model

model = load_model()

def preprocess(image: np.ndarray) -> np.ndarray:
    kernel = np.array([[0, -1, 0], [-1, 5, -1], [0, -1, 0]])
    image = cv2.filter2D(image, -1, kernel)
    image = image / 255.0
    return image.reshape(-1, 224, 224, 3)

# Convierte ObjectId a string para poder enviarlo como JSON
def serialize(doc):
    doc["_id"] = str(doc["_id"])
    return doc

@app.post("/predict")
async def predict(file: UploadFile = File(...)):
    contents = await file.read()

    # Procesar imagen
    image = Image.open(BytesIO(contents)).convert("RGB").resize((224, 224))
    image_np = np.array(image)
    processed = preprocess(image_np)
    pred = model.predict(processed)[0]
    results = {CLASS_NAMES[i]: round(float(pred[i]) * 100, 2) for i in range(8)}

    # Guardar imagen como base64 para el historial
    buffered = BytesIO()
    image.save(buffered, format="JPEG")
    img_b64 = base64.b64encode(buffered.getvalue()).decode("utf-8")

    # Guardar en MongoDB
    doc = {
        "filename": file.filename,
        "timestamp": datetime.now().isoformat(),
        "predictions": results,
        "image": img_b64,
    }
    result = await history_collection.insert_one(doc)
    doc["_id"] = str(result.inserted_id)

    return {"predictions": results, "id": doc["_id"]}

@app.get("/history")
async def get_history():
    docs = await history_collection.find().sort("timestamp", -1).to_list(50)
    return [serialize(doc) for doc in docs]

@app.delete("/history/{item_id}")
async def delete_history(item_id: str):
    await history_collection.delete_one({"_id": ObjectId(item_id)})
    return {"deleted": item_id}