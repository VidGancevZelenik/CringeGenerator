import io
import os
import socket

from flask import Flask, jsonify, render_template, request, send_file

from memegen import FORMATS, make_meme

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024  # 10 MB


def read_style(form, pos):
    """Prebere nastavitve teksta (barva, velikost, krepko, ležeče, podčrtano)."""
    def flag(name, default):
        value = form.get(f"{pos}_{name}")
        return default if value is None else value == "1"

    try:
        size = max(8, min(int(form.get(f"{pos}_font_size", "")), 600))
    except ValueError:
        size = None  # samodejna velikost
    return {
        "color": form.get(f"{pos}_text_color"),
        "size": size,
        "bold": flag("bold", True),
        "italic": flag("italic", False),
        "underline": flag("underline", False),
    }


@app.route("/")
def index():
    return render_template(
        "index.html",
        in_docker=os.path.exists("/.dockerenv"),
        hostname=socket.gethostname(),
    )


@app.route("/generate", methods=["POST"])
def generate():
    """Prejme sliko in nastavitve, vrne PNG z memom."""
    file = request.files.get("image")
    if not file or not file.filename:
        return jsonify(error="Izberite sliko ali jo posnemite s kamero."), 400

    form = request.form
    fmt = form.get("format", "none")
    if fmt not in FORMATS:
        fmt = "none"

    try:
        png = make_meme(
            file.read(),
            fmt=fmt,
            top=form.get("top_text", "").strip()[:120],
            bottom=form.get("bottom_text", "").strip()[:120],
            top_bar=form.get("top_bar_color"),
            bottom_bar=form.get("bottom_bar_color"),
            top_style=read_style(form, "top"),
            bottom_style=read_style(form, "bottom"),
        )
    except ValueError as exc:
        return jsonify(error=str(exc)), 400

    return send_file(io.BytesIO(png), mimetype="image/png")


@app.errorhandler(413)
def too_large(_):
    return jsonify(error="Slika je prevelika (največ 10 MB)."), 413


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port)
