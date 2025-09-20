# app.py - Your Secure Backend
import os
from flask import Flask, request, jsonify
from dotenv import load_dotenv
import requests

load_dotenv() # This loads the .env file

app = Flask(__name__)

GEMINI_API_KEY = os.getenv('GEMINI_API_KEY') # Safely gets key from .env
GEMINI_API_URL = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key={GEMINI_API_KEY}"

# Your frontend will send requests to this new endpoint
@app.route('/api/agent', methods=['POST'])
def agent_proxy():
    # Get the request data from your frontend
    frontend_data = request.json
    
    # Make the secure request to the REAL Gemini API from your server
    response = requests.post(GEMINI_API_URL, json=frontend_data)
    
    # Send the response from Gemini back to your frontend
    return jsonify(response.json())

if __name__ == '__main__':
    app.run(debug=True)