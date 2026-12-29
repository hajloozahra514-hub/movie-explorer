
let movies = [];
let favorites = [];
let watched = [];
let watchLater = [];
let displayedMovies = [];

// Load movies from database
async function loadMovies() {
    try {
        const response = await fetch("/api/movies");

        if (!response.ok) {
            throw new Error("Failed to load movies");
        }

        movies = await response.json();
        displayMovies(movies);

        await loadUserLists();

    } catch (error) {
        console.error("Error:", error);
        document.getElementById("movieGrid").innerHTML =
            "<p>Could not load movies. Please try again.</p>";
    }
}

// Display movies
function displayMovies(movieList) {
    const movieGrid = document.getElementById("movieGrid");

    displayedMovies = movieList;
    movieGrid.innerHTML = "";

    movieList.forEach(movie => {
        movieGrid.innerHTML += `
            <div class="movie-card">
                <img src="${movie.poster}" alt="${movie.title}">
                <div class="movie-info">
                    <h3>${movie.title}</h3>
                    <p>${movie.year} | ${movie.genre}</p>
                    <p>⭐ ${movie.rating}</p>

                    <div class="movie-actions">
                        <button onclick='addFavorite(${JSON.stringify(movie.id)})'>
                            Favorite
                        </button>

                        <button onclick='addWatched(${JSON.stringify(movie.id)})'>
                            Watched
                        </button>

                        <button onclick='addWatchLater(${JSON.stringify(movie.id)})'>
                            Watch Later
                        </button>
                    </div>
                </div>
            </div>
        `;
    });
}

// Search movies using OMDb API
async function searchMovie() {
    const searchInput = document.getElementById("searchInput");
    const searchText = searchInput.value.trim();

    if (!searchText) {
        displayMovies(movies);
        return;
    }

    try {
        const response = await fetch(
            `/api/search?title=${encodeURIComponent(searchText)}`
        );

        const movie = await response.json();

        if (movie.Response === "True") {
            displayMovies([{
                id: movie.imdbID,
                title: movie.Title,
                year: movie.Year,
                genre: movie.Genre,
                rating: movie.imdbRating,
                poster: movie.Poster
            }]);
        } else {
            displayedMovies = [];
            document.getElementById("movieGrid").innerHTML =
                "<p>Movie not found!</p>";
        }

    } catch (error) {
        console.error("Search error:", error);
        document.getElementById("movieGrid").innerHTML =
            "<p>Search failed. Please try again.</p>";
    }
}

// Save movie to a user list
async function addToList(id, listType) {
    const movie = displayedMovies.find(
        m => String(m.id) === String(id)
    );

    if (!movie) {
        alert("Movie not found!");
        return;
    }

    try {
        const response = await fetch(`/api/lists/${listType}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(movie)
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Could not save movie");
        }

        await loadUserLists();
        alert("Movie saved successfully!");

    } catch (error) {
        console.error("Save error:", error);
        alert("Could not save movie. Please try again.");
    }
}

// Add to Favorites
function addFavorite(id) {
    addToList(id, "favorites");
}

// Add to Watched
function addWatched(id) {
    addToList(id, "watched");
}

// Add to Watch Later
function addWatchLater(id) {
    addToList(id, "watchLater");
}

// Load saved user lists
async function loadUserLists() {
    try {
        const [favoriteResponse, watchedResponse, laterResponse] =
            await Promise.all([
                fetch("/api/lists/favorites"),
                fetch("/api/lists/watched"),
                fetch("/api/lists/watchLater")
            ]);

        if (
            !favoriteResponse.ok ||
            !watchedResponse.ok ||
            !laterResponse.ok
        ) {
            throw new Error("Could not load movie lists");
        }

        favorites = await favoriteResponse.json();
        watched = await watchedResponse.json();
        watchLater = await laterResponse.json();

        updateDashboard();

    } catch (error) {
        console.error("List loading error:", error);
    }
}

// Update dashboard counters
function updateDashboard() {
    document.getElementById("totalMovies").textContent = movies.length;
    document.getElementById("favorites").textContent = favorites.length;
    document.getElementById("watched").textContent = watched.length;
    document.getElementById("watchLater").textContent = watchLater.length;
}

// Load movies when page opens
document.addEventListener("DOMContentLoaded", loadMovies);


