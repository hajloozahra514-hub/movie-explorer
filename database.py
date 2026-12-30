import sqlite3

def create_database():
    connection = sqlite3.connect("movies.db")
    cursor = connection.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS movies (
            id INTEGER PRIMARY KEY,
            title TEXT NOT NULL,
            year INTEGER,
            genre TEXT,
            rating REAL,
            poster TEXT
        )
    """)

    sample_movies = [
        (1, "Inception", 2010, "Sci-Fi", 8.8,
         "https://placehold.co/300x450?text=Inception"),
        (2, "Interstellar", 2014, "Sci-Fi", 8.7,
         "https://placehold.co/300x450?text=Interstellar"),
        (3, "Titanic", 1997, "Romance", 7.9,
         "https://placehold.co/300x450?text=Titanic")
    ]

    cursor.executemany("""
        INSERT OR IGNORE INTO movies
        (id, title, year, genre, rating, poster)
        VALUES (?, ?, ?, ?, ?, ?)
    """, sample_movies)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_movie_lists (
            movie_id TEXT NOT NULL,
            list_type TEXT NOT NULL,
            title TEXT NOT NULL,
            year TEXT,
            genre TEXT,
            rating TEXT,
            poster TEXT,
            PRIMARY KEY (movie_id, list_type)
        )
    """)

    # Store personal ratings separately from IMDb ratings
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS movie_ratings (
            movie_id TEXT PRIMARY KEY,
            personal_rating INTEGER NOT NULL
                CHECK(personal_rating BETWEEN 1 AND 10)
        )
    """)

    connection.commit()
    connection.close()

    print("Database created successfully!")


if __name__ == "__main__":
    create_database()