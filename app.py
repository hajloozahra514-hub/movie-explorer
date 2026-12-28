
from flask import Flask, jsonify, send_from_directory, request
import sqlite3
import os
import requests
from dotenv import load_dotenv

load_dotenv()

OMDB_API_KEY = os.getenv("OMDB_API_KEY")

app = Flask(__name__, static_folder=None)


def get_movies_from_database():
    connection = sqlite3.connect("movies.db")
    connection.row_factory = sqlite3.Row

    cursor = connection.cursor()
    cursor.execute("SELECT * FROM movies")

    movies = [dict(row) for row in cursor.fetchall()]

    connection.close()
    return movies


def search_movie_from_omdb(title):
    url = "https://www.omdbapi.com/"

    params = {
        "apikey": OMDB_API_KEY,
        "t": title,
        "plot": "full"
    }

    response = requests.get(url, params=params)
    return response.json()


@app.route("/")
def home():
    return send_from_directory(".", "index.html")


@app.route("/style.css")
def style():
    return send_from_directory(".", "style.css")


@app.route("/script.js")
def script():
    return send_from_directory(".", "script.js")


@app.route("/api/health")
def health():
    return jsonify({
        "status": "success",
        "message": "Movie Explorer Backend is running!"
    })


@app.route("/api/movies")
def get_movies():
    return jsonify(get_movies_from_database())


@app.route("/api/search")
def search_movie():
    title = request.args.get("title")

    if not title:
        return jsonify({"error": "Please enter a movie title"}), 400

    movie = search_movie_from_omdb(title)
    return jsonify(movie)


if __name__ == "__main__":
    app.run(debug=True)

