
let movies = [];
let favorites = [];
let watched = [];
let watchLater = [];

async function loadMovies() {
    try {
        const response = await fetch("/api/movies");

        if (!response.ok) {
            throw new Error("Failed to load movies");
        }

        movies = await response.json();
        displayMovies(movies);
        updateDashboard();

    } catch (error) {
        console.error("Error:", error);
        document.getElementById("movieGrid").innerHTML =
            "<p>Could not load movies. Please try again.</p>";
    }
}

function displayMovies(movieList) {
    const movieGrid = document.getElementById("movieGrid");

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
                        <button onclick="addFavorite(${movie.id})">
                            Favorite
                        </button>

                        <button onclick="addWatched(${movie.id})">
                            Watched
                        </button>

                        <button onclick="addWatchLater(${movie.id})">
                            Watch Later
                        </button>
                    </div>
                </div>
            </div>
        `;
    });
}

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
            document.getElementById("movieGrid").innerHTML =
                "<p>Movie not found!</p>";
        }

    } catch (error) {
        console.error("Search error:", error);
        document.getElementById("movieGrid").innerHTML =
            "<p>Search failed. Please try again.</p>";
    }
}


function addFavorite(id) {
    if (!favorites.includes(id)) {
        favorites.push(id);
    }
    updateDashboard();
}

function addWatched(id) {
    if (!watched.includes(id)) {
        watched.push(id);
    }
    updateDashboard();
}

function addWatchLater(id) {
    if (!watchLater.includes(id)) {
        watchLater.push(id);
    }
    updateDashboard();
}


function updateDashboard() {
    document.getElementById("totalMovies").textContent = movies.length;
    document.getElementById("favorites").textContent = favorites.length;
    document.getElementById("watched").textContent = watched.length;
    document.getElementById("watchLater").textContent = watchLater.length;
}

document.addEventListener("DOMContentLoaded", loadMovies);

