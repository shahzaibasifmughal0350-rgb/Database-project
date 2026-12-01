"""
run.py - starts the DentalPro development server.

Usage:
    python run.py
Then open http://127.0.0.1:5000 in your browser.
"""
from app import create_app

app = create_app()

if __name__ == "__main__":
    # debug=True reloads the server automatically when you edit Python files.
    app.run(host="127.0.0.1", port=5000, debug=True)
