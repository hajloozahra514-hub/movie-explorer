
from flask import Flask, jsonify, send_from_directory, request
import sqlite3
import os
import requests
from dotenv import load_dotenv

load_dotenv()

OMDB_API_KEY = os.getenv("OMDB_API_KEY")

app = Flask(__name__, static_folder=None)

VALID_LISTS = ["favorites", "watched", "watchLater"]


# Connect to database
def get_connection():
    connection = sqlite3.connect("movies.db")
    connection.row_factory = sqlite3.Row
    return connection


# Get movies from main database
def get_movies_from_database():
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("SELECT * FROM movies")
    movies = [dict(row) for row in cursor.fetchall()]

    connection.close()
    return movies


# Save movie to a user list
def save_movie_to_list(movie, list_type):
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        INSERT OR REPLACE INTO user_movie_lists
        (movie_id, list_type, title, year, genre, rating, poster)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (
        str(movie["id"]),
        list_type,
        movie["title"],
        movie.get("year"),
        movie.get("genre"),
        movie.get("rating"),
        movie.get("poster")
    ))

    connection.commit()
    connection.close()


# Get movies from a user list
def get_movies_from_list(list_type):
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT
            movie_id AS id,
            title,
            year,
            genre,
            rating,
            poster
        FROM user_movie_lists
        WHERE list_type = ?
    """, (list_type,))

    movies = [dict(row) for row in cursor.fetchall()]

    connection.close()
    return movies


# Search movie using OMDb
def search_movie_from_omdb(title):
    if not OMDB_API_KEY:
        return {"Error": "OMDb API key is missing"}

    url = "https://www.omdbapi.com/"

    params = {
        "apikey": OMDB_API_KEY,
        "t": title,
        "plot": "full"
    }

    response = requests.get(url, params=params, timeout=15)
    response.raise_for_status()

    return response.json()


# Home page
@app.route("/")
def home():
    return send_from_directory(".", "index.html")


# CSS file
@app.route("/style.css")
def style():
    return send_from_directory(".", "style.css")


# JavaScript file
@app.route("/script.js")
def script():
    return send_from_directory(".", "script.js")


# Backend health check
@app.route("/api/health")
def health():
    return jsonify({
        "status": "success",
        "message": "Movie Explorer Backend is running!"
    })


# Get all database movies
@app.route("/api/movies")
def get_movies():
    return jsonify(get_movies_from_database())


# Search movie
@app.route("/api/search")
def search_movie():
    title = request.args.get("title", "").strip()

    if not title:
        return jsonify({
            "error": "Please enter a movie title"
        }), 400

    try:
        movie = search_movie_from_omdb(title)
        return jsonify(movie)

    except requests.RequestException:
        return jsonify({
            "error": "Could not connect to OMDb"
        }), 502


# Get a user collection
@app.route("/api/lists/<list_type>", methods=["GET"])
def get_user_list(list_type):
    if list_type not in VALID_LISTS:
        return jsonify({"error": "Invalid list type"}), 400

    return jsonify(get_movies_from_list(list_type))


# Add a movie to a user collection
@app.route("/api/lists/<list_type>", methods=["POST"])
def add_movie_to_user_list(list_type):
    if list_type not in VALID_LISTS:
        return jsonify({"error": "Invalid list type"}), 400

    movie = request.get_json(silent=True)

    if not movie:
        return jsonify({"error": "Invalid movie data"}), 400

    if not movie.get("id") or not movie.get("title"):
        return jsonify({"error": "Movie ID and title are required"}), 400

    try:
        save_movie_to_list(movie, list_type)

        return jsonify({
            "status": "success",
            "message": "Movie saved successfully"
        }), 200

    except sqlite3.Error:
        app.logger.exception("Database error while saving movie")

        return jsonify({
            "error": "Could not save movie to database"
        }), 500


# Remove a movie from a user collection
@app.route("/api/lists/<list_type>/<movie_id>", methods=["DELETE"])
def remove_movie_from_user_list(list_type, movie_id):
    if list_type not in VALID_LISTS:
        return jsonify({"error": "Invalid list type"}), 400

    connection = get_connection()
    cursor = connection.cursor()

    try:
        cursor.execute("""
            DELETE FROM user_movie_lists
            WHERE movie_id = ? AND list_type = ?
        """, (str(movie_id), list_type))

        deleted_count = cursor.rowcount

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Movie removed successfully",
            "deleted_count": deleted_count
        }), 200

    except sqlite3.Error:
        connection.rollback()
        app.logger.exception("Database error while deleting movie")

        return jsonify({
            "error": "Could not remove movie"
        }), 500

    finally:
        connection.close()


if __name__ == "__main__":
    app.run(debug=True)
