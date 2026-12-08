import base64
import os
import socket

from flask import Flask, render_template, request

from memegen import make_meme

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024  # 10 MB


def page(**extra):
    info = {
        "in_docker": os.path.exists("/.dockerenv"),
        "hostname": socket.gethostname(),
    }
    return render_template("index.html", **info, **extra)


@app.route("/")
def index():
    return page()


@app.route("/generate", methods=["POST"])
def generate():
    top = request.form.get("top_text", "").strip()
    bottom = request.form.get("bottom_text", "").strip()
    file = request.files.get("image")

    if not file or not file.filename:
        return page(error="Izberite sliko ali jo posnemite s kamero.",
                    top_text=top, bottom_text=bottom)
    try:
        png = make_meme(file.read(), top, bottom)
    except ValueError as exc:
        return page(error=str(exc), top_text=top, bottom_text=bottom)

    meme = base64.b64encode(png).decode("ascii")
    return page(meme=meme, top_text=top, bottom_text=bottom)


@app.errorhandler(413)
def too_large(_):
    return page(error="Slika je prevelika (največ 10 MB)."), 413


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port)
