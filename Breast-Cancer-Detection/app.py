import os
os.environ["TF_USE_LEGACY_KERAS"] = "1"

import tensorflow as tf
import numpy as np
import cv2
import gradio as gr
from gradio.themes.utils import colors, fonts, sizes
from weights import download_weights
from model import download_model

def main():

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

    def preprocess(image):
        kernel = np.array([[0, -1, 0], [-1, 5, -1], [0, -1, 0]])
        return cv2.filter2D(image, -1, kernel)

    class_names = [
        'Benign with Density=1',  'Malignant with Density=1',
        'Benign with Density=2',  'Malignant with Density=2',
        'Benign with Density=3',  'Malignant with Density=3',
        'Benign with Density=4',  'Malignant with Density=4'
    ]

    def predict_img(img):
        if img is None:
            return {}
        img = preprocess(img)
        img = img / 255.0
        img = img.reshape(-1, 224, 224, 3)
        pred = model.predict(img)[0]
        return {class_names[i]: float(pred[i]) for i in range(8)}

    # Tema base Soft con hue rosa y fuente médica limpia
    theme = gr.themes.Soft(
        primary_hue=colors.pink,
        secondary_hue=colors.rose,
        neutral_hue=colors.gray,
        radius_size=sizes.radius_md,
        font=[fonts.GoogleFont("Inter"), "ui-sans-serif", "sans-serif"],
    ).set(
        body_background_fill="#fdf6f9",
        background_fill_primary="#ffffff",
        background_fill_secondary="#fff0f5",
        border_color_primary="#f9a8c9",
        button_primary_background_fill="#e91e8c",
        button_primary_background_fill_hover="#c2185b",
        button_primary_text_color="#ffffff",
        block_label_text_color="#9c2e5a",
        block_label_text_weight="600",
    )

    css = """
        /* Forzar modo claro siempre */
        html, body { color-scheme: light !important; }

        /* Contenedor compacto sin scroll */
        .gradio-container {
            max-width: 900px !important;
            margin: 0 auto !important;
            padding: 0 12px !important;
        }

        /* Header compacto */
        #header {
            background: linear-gradient(135deg, #fce4ec, #ffffff);
            border-bottom: 2px solid #f48fb1;
            border-radius: 12px;
            padding: 10px 20px !important;
            margin-bottom: 8px !important;
            display: flex;
            align-items: center;
            gap: 12px;
        }
        #header h1 {
            font-size: 1.3rem !important;
            color: #880e4f !important;
            margin: 0 !important;
            font-weight: 700;
        }
        #header p {
            font-size: 0.78rem !important;
            color: #ad5275 !important;
            margin: 0 !important;
        }

        /* Reducir padding interno de bloques */
        .gr-block, .gr-box {
            padding: 8px !important;
        }

        /* Botón de análisis */
        #analyze-btn {
            width: 100% !important;
            margin-top: 6px !important;
            font-size: 0.95rem !important;
            padding: 10px !important;
            border-radius: 8px !important;
            font-weight: 600 !important;
        }

        /* Disclaimer pequeño al fondo */
        #disclaimer {
            text-align: center;
            font-size: 0.72rem;
            color: #b07090;
            margin-top: 6px !important;
            padding: 4px !important;
        }

        /* Compactar la imagen */
        .image-container { max-height: 240px !important; }
    """

    with gr.Blocks(theme=theme, css=css) as demo:

        # Header
        with gr.Row(elem_id="header"):
            gr.Markdown(
                "🏥 **Breast Cancer Density Classifier**  \n"
                "Sube una mamografía para clasificar densidad y tipo de tejido."
            )

        # Cuerpo principal lado a lado
        with gr.Row(equal_height=True):
            with gr.Column(scale=1):
                image_input = gr.Image(
                    type="numpy",
                    image_mode="RGB",
                    width=224,
                    height=224,
                    label="📷 Imagen de Mamografía",
                    sources=["upload", "clipboard"],
                )
                analyze_btn = gr.Button(
                    "🔬 Analizar imagen",
                    variant="primary",
                    elem_id="analyze-btn"
                )

            with gr.Column(scale=1):
                label_output = gr.Label(
                    num_top_classes=8,
                    label="📊 Resultados del Análisis",
                )

        analyze_btn.click(fn=predict_img, inputs=image_input, outputs=label_output)

        gr.Markdown(
            "⚠️ *Solo para uso de investigación. No sustituye diagnóstico médico profesional.*",
            elem_id="disclaimer"
        )

    demo.launch(debug=True, share=True)

if __name__ == '__main__':
    main()