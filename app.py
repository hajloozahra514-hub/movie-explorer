
from flask import Flask, jsonify, send_from_directory, request
import sqlite3
import os
import requests
from dotenv import load_dotenv

load_dotenv()

OMDB_API_KEY = os.getenv("OMDB_API_KEY")

app = Flask(__name__, static_folder=None)

VALID_LISTS = ["favorites", "watched", "watchLater"]


# Connect to database and safely create ratings table if needed
def get_connection():
    connection = sqlite3.connect("movies.db")
    connection.row_factory = sqlite3.Row

    connection.execute("""
        CREATE TABLE IF NOT EXISTS movie_ratings (
            movie_id TEXT PRIMARY KEY,
            personal_rating INTEGER NOT NULL
                CHECK(personal_rating BETWEEN 1 AND 10)
        )
    """)
    # Add date column safely without deleting existing data
    columns = [
        row["name"]
        for row in connection.execute(
            "PRAGMA table_info(user_movie_lists)"
        ).fetchall()
    ]

    if "added_at" not in columns:
        connection.execute("""
            ALTER TABLE user_movie_lists
            ADD COLUMN added_at TEXT
        """)
    connection.commit()
    return connection


# Get movies from main database
def get_movies_from_database():
    connection = get_connection()

    try:
        cursor = connection.cursor()

        cursor.execute("""
            SELECT movies.*,
                   movie_ratings.personal_rating
            FROM movies
            LEFT JOIN movie_ratings
            ON CAST(movies.id AS TEXT) = movie_ratings.movie_id
        """)

        return [dict(row) for row in cursor.fetchall()]

    finally:
        connection.close()


# Save movie to a user list
def save_movie_to_list(movie, list_type):
    connection = get_connection()

    try:
        connection.execute("""
            INSERT INTO user_movie_lists
            (movie_id, list_type, title, year, genre, rating, poster, added_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)

            ON CONFLICT(movie_id, list_type)
            DO UPDATE SET
                title = excluded.title,
                year = excluded.year,
                genre = excluded.genre,
                rating = excluded.rating,
                poster = excluded.poster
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

    finally:
        connection.close()

# Get movies from a user list
def get_movies_from_list(list_type):
    connection = get_connection()

    try:
        cursor = connection.cursor()

        cursor.execute("""
            SELECT
                user_movie_lists.movie_id AS id,
                user_movie_lists.title,
                user_movie_lists.year,
                user_movie_lists.genre,
                user_movie_lists.rating,
                user_movie_lists.poster,
                movie_ratings.personal_rating
            FROM user_movie_lists
            LEFT JOIN movie_ratings
            ON user_movie_lists.movie_id = movie_ratings.movie_id
            WHERE user_movie_lists.list_type = ?
        """, (list_type,))

        return [dict(row) for row in cursor.fetchall()]

    finally:
        connection.close()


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


# Get all personal ratings
@app.route("/api/ratings", methods=["GET"])
def get_all_personal_ratings():
    connection = get_connection()

    try:
        cursor = connection.cursor()

        cursor.execute("""
            SELECT movie_id, personal_rating
            FROM movie_ratings
        """)

        ratings = [dict(row) for row in cursor.fetchall()]

        return jsonify(ratings)

    finally:
        connection.close()


# Get a personal rating for one movie
@app.route("/api/ratings/<path:movie_id>", methods=["GET"])
def get_personal_rating(movie_id):
    connection = get_connection()

    try:
        cursor = connection.cursor()

        cursor.execute("""
            SELECT personal_rating
            FROM movie_ratings
            WHERE movie_id = ?
        """, (str(movie_id),))

        result = cursor.fetchone()

        return jsonify({
            "movie_id": movie_id,
            "personal_rating": result["personal_rating"] if result else None
        })

    finally:
        connection.close()


# Add or update a personal rating
@app.route("/api/ratings/<path:movie_id>", methods=["PUT", "POST"])
def save_personal_rating(movie_id):
    data = request.get_json(silent=True) or {}
    rating = data.get("personal_rating")

    if isinstance(rating, bool) or not isinstance(rating, int):
        return jsonify({
            "error": "Rating must be a whole number"
        }), 400

    if rating < 1 or rating > 10:
        return jsonify({
            "error": "Rating must be between 1 and 10"
        }), 400

    connection = get_connection()

    try:
        connection.execute("""
            INSERT INTO movie_ratings (movie_id, personal_rating)
            VALUES (?, ?)
            ON CONFLICT(movie_id)
            DO UPDATE SET personal_rating = excluded.personal_rating
        """, (str(movie_id), rating))

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Personal rating saved successfully",
            "movie_id": movie_id,
            "personal_rating": rating
        })

    except sqlite3.Error:
        connection.rollback()
        app.logger.exception("Database error while saving personal rating")

        return jsonify({
            "error": "Could not save personal rating"
        }), 500

    finally:
        connection.close()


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
        return jsonify({
            "error": "Movie ID and title are required"
        }), 400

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
@app.route("/api/lists/<list_type>/<path:movie_id>", methods=["DELETE"])
def remove_movie_from_user_list(list_type, movie_id):
    if list_type not in VALID_LISTS:
        return jsonify({"error": "Invalid list type"}), 400

    connection = get_connection()

    try:
        cursor = connection.cursor()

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

# =====================================
# DASHBOARD REPORTS
# =====================================

@app.route("/api/dashboard")
def dashboard_reports():
    connection = get_connection()

    try:
        cursor = connection.cursor()

        # Total unique saved movies
        cursor.execute("""
            SELECT COUNT(DISTINCT movie_id)
            FROM user_movie_lists
        """)
        total_saved = cursor.fetchone()[0]

        # Favorites count
        cursor.execute("""
            SELECT COUNT(DISTINCT movie_id)
            FROM user_movie_lists
            WHERE list_type = 'favorites'
        """)
        favorite_count = cursor.fetchone()[0]

        # Watched count
        cursor.execute("""
            SELECT COUNT(DISTINCT movie_id)
            FROM user_movie_lists
            WHERE list_type = 'watched'
        """)
        watched_count = cursor.fetchone()[0]

        # Unwatched saved movies
        cursor.execute("""
            SELECT COUNT(DISTINCT movie_id)
            FROM user_movie_lists
            WHERE movie_id NOT IN (
                SELECT movie_id
                FROM user_movie_lists
                WHERE list_type = 'watched'
            )
        """)
        unwatched_count = cursor.fetchone()[0]

        # Average personal rating of favorite movies
        cursor.execute("""
            SELECT AVG(movie_ratings.personal_rating)
            FROM user_movie_lists
            JOIN movie_ratings
            ON user_movie_lists.movie_id = movie_ratings.movie_id
            WHERE user_movie_lists.list_type = 'favorites'
        """)
        average_rating = cursor.fetchone()[0]

        # Genre distribution
        cursor.execute("""
            SELECT DISTINCT movie_id, genre
            FROM user_movie_lists
            WHERE genre IS NOT NULL
        """)

        genre_counts = {}

        for row in cursor.fetchall():
            for genre in row["genre"].split(","):
                genre = genre.strip()

                if genre and genre != "N/A":
                    genre_counts[genre] = (
                        genre_counts.get(genre, 0) + 1
                    )

        genre_distribution = [
            {"genre": genre, "count": count}
            for genre, count in sorted(
                genre_counts.items(),
                key=lambda item: item[1],
                reverse=True
            )
        ]

        # Watched movies over time
        cursor.execute("""
            SELECT DATE(added_at) AS watched_date,
                   COUNT(DISTINCT movie_id) AS total
            FROM user_movie_lists
            WHERE list_type = 'watched'
              AND added_at IS NOT NULL
            GROUP BY DATE(added_at)
            ORDER BY watched_date
        """)

        watched_history = [
            dict(row) for row in cursor.fetchall()
        ]

        return jsonify({
            "stats": {
                "total_saved": total_saved,
                "favorites": favorite_count,
                "watched": watched_count,
                "unwatched": unwatched_count,
                "average_favorite_rating": round(
                    average_rating, 1
                ) if average_rating is not None else None
            },
            "genre_distribution": genre_distribution,
            "watched_history": watched_history
        })

    finally:
        connection.close()
if __name__ == "__main__":
    app.run(debug=True)
