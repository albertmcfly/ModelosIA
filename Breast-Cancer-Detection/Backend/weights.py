import os
os.environ["TF_USE_LEGACY_KERAS"] = "1"

import gdown
import tensorflow as tf

def download_weights():
    os.makedirs("weights", exist_ok=True)
    if os.path.exists("weights/modeldense1.keras"): 
        return
    gdown.download(
        id="1--7p9rRJy7WU4OmomkzM8i0veetZctTT",
        output="weights/modeldense1.h5",
        quiet=False
    )

    model = tf.keras.models.load_model("weights/modeldense1.h5")
    model.save("weights/modeldense1.keras")
    os.remove("weights/modeldense1.h5")