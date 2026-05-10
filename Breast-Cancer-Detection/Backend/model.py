import os
os.environ["TF_USE_LEGACY_KERAS"] = "1"

import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers, regularizers
from tensorflow.keras.applications import DenseNet201

def download_model():
    os.makedirs("model", exist_ok=True)
    if os.path.exists("model/model.keras"):  # ✅ ya existe, no volver a crear
        return
    model = keras.Sequential()
    conv_base = DenseNet201(
        input_shape=(224, 224, 3),
        include_top=False,
        pooling='max',
        weights='imagenet'
    )
    model.add(conv_base)
    model.add(layers.BatchNormalization())
    model.add(layers.Dense(2048, activation='relu',
                           kernel_regularizer=regularizers.l1_l2(l1=0.01, l2=0.01)))
    model.add(layers.BatchNormalization())
    model.add(layers.Dense(8, activation='softmax'))

    train_layers = conv_base.layers[::-1][:5]
    for layer in conv_base.layers:
        layer.trainable = layer in train_layers

    model.save("model/model.keras")