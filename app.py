
from flask import Flask, jsonify, send_from_directory, request
import sqlite3
from flask import abort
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
def save_movie_to_list(movie, list_type):
    connection = sqlite3.connect("movies.db")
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
def get_movies_from_list(list_type):
    connection = sqlite3.connect("movies.db")
    connection.row_factory = sqlite3.Row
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


@app.route("/api/lists/<list_type>", methods=["GET"])
def get_user_list(list_type):
    if list_type not in ["favorites", "watched", "watchLater"]:
        return jsonify({"error": "Invalid list type"}), 400

    return jsonify(get_movies_from_list(list_type))


@app.route("/api/lists/<list_type>", methods=["POST"])
def add_movie_to_user_list(list_type):
    if list_type not in ["favorites", "watched", "watchLater"]:
        return jsonify({"error": "Invalid list type"}), 400
@app.route("/api/lists/<list_type>/<movie_id>", methods=["DELETE"])
def remove_movie_from_user_list(list_type, movie_id):
    if list_type not in ["favorites", "watched", "watchLater"]:
        return jsonify({"error": "Invalid list type"}), 400

    connection = sqlite3.connect("movies.db")
    cursor = connection.cursor()

    cursor.execute("""
        DELETE FROM user_movie_lists
        WHERE movie_id = ? AND list_type = ?
    """, (str(movie_id), list_type))

    deleted_count = cursor.rowcount

    connection.commit()
    connection.close()

    return jsonify({
        "status": "success",
        "deleted_count": deleted_count,
        "movie_id": movie_id,
        "list_type": list_type
    })
    movie = request.get_json()

    if not movie or not movie.get("id") or not movie.get("title"):
        return jsonify({"error": "Invalid movie data"}), 400

    save_movie_to_list(movie, list_type)

    return jsonify({
        "status": "success",
        "message": "Movie saved successfully"
    })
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

