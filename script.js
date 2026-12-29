
let movies = [];
let favorites = [];
let watched = [];
let watchLater = [];
let displayedMovies = [];

// Load movies
async function loadMovies() {
    try {
        const response = await fetch("/api/movies");

        if (!response.ok) {
            throw new Error("Failed to load movies");
        }

        movies = await response.json();

        // Get real posters from OMDb for sample movies
        movies = await Promise.all(
            movies.map(async (movie) => {
                if (!movie.poster || movie.poster.includes("placehold.co")) {
                    try {
                        const posterResponse = await fetch(
                            `/api/search?title=${encodeURIComponent(movie.title)}`
                        );

                        const details = await posterResponse.json();

                        if (
                            details.Response === "True" &&
                            details.Poster &&
                            details.Poster !== "N/A"
                        ) {
                            movie.poster = details.Poster;
                        }
                    } catch (error) {
                        console.error("Poster loading error:", error);
                    }
                }

                return movie;
            })
        );

        displayMovies(movies);
        await loadUserLists();

    } catch (error) {
        console.error("Error:", error);

        document.getElementById("movieGrid").innerHTML =
            "<p>Could not load movies. Please try again.</p>";
    }
}

// Display movies
function displayMovies(movieList, showRemove = false, listType = "") {
    const movieGrid = document.getElementById("movieGrid");

    displayedMovies = movieList;
    movieGrid.innerHTML = "";

    if (movieList.length === 0) {
        movieGrid.innerHTML = "<p>No movies found in this list.</p>";
        return;
    }

    movieList.forEach(movie => {
        movieGrid.innerHTML += `
            <div class="movie-card">
                <img src="${movie.poster}" alt="${movie.title}">
                <div class="movie-info">
                    <h3>${movie.title}</h3>
                    <p>${movie.year} | ${movie.genre}</p>
                    <p>⭐ ${movie.rating}</p>

                    <div class="movie-actions">
                        ${showRemove
                            ? `<button onclick='removeFromList(${JSON.stringify(movie.id)}, ${JSON.stringify(listType)})'>
                                Remove
                               </button>`
                            : `
                                <button onclick='addFavorite(${JSON.stringify(movie.id)})'>
                                    Favorite
                                </button>

                                <button onclick='addWatched(${JSON.stringify(movie.id)})'>
                                    Watched
                                </button>

                                <button onclick='addWatchLater(${JSON.stringify(movie.id)})'>
                                    Watch Later
                                </button>
                            `
                        }
                    </div>
                </div>
            </div>
        `;
    });
}

// Search movies
async function searchMovie() {
    const searchText =
        document.getElementById("searchInput").value.trim();

    if (!searchText) {
        showHome();
        return;
    }

    try {
        const response = await fetch(
            `/api/search?title=${encodeURIComponent(searchText)}`
        );

        const movie = await response.json();

        if (movie.Response === "True") {
            document.getElementById("movieSectionTitle").textContent =
                "Search Results";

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

// Save movie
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
            throw new Error(result.error);
        }

        await loadUserLists();
        alert("Movie saved successfully!");

    } catch (error) {
        console.error("Save error:", error);
        alert("Could not save movie.");
    }
} 
function addFavorite(id) {
    addToList(id, "favorites");
}

function addWatched(id) {
    addToList(id, "watched");
}

function addWatchLater(id) {
    addToList(id, "watchLater");
}

// Load saved lists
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
            throw new Error("Could not load lists");
        }

        favorites = await favoriteResponse.json();
        watched = await watchedResponse.json();
        watchLater = await laterResponse.json();

        updateDashboard();

    } catch (error) {
        console.error("List loading error:", error);
    }
}

// Show a saved collection
function showCollection(listType) {
    const collections = {
        favorites: favorites,
        watched: watched,
        watchLater: watchLater
    };

    const titles = {
        favorites: "❤️ My Favorites",
        watched: "👁 Watched Movies",
        watchLater: "📌 Watch Later"
    };

    document.getElementById("movieSectionTitle").textContent =
        titles[listType];

    displayMovies(collections[listType], true, listType);
}

// Return to dashboard
function showHome() {
    document.getElementById("movieSectionTitle").textContent =
        "Popular Movies";

    displayMovies(movies);
}

// Remove movie from a collection
async function removeFromList(id, listType) {
    try {
        const response = await fetch(
            `/api/lists/${listType}/${encodeURIComponent(id)}`,
            { method: "DELETE" }
        );

        if (!response.ok) {
            throw new Error("Could not remove movie");
        }

        const result = await response.json();

console.log("Delete result:", result);

await loadUserLists();
showCollection(listType);

alert("Deleted records: " + result.deleted_count);
    } catch (error) {
        console.error("Remove error:", error);
        alert("Could not remove movie.");
    }
}

// Update dashboard
function updateDashboard() {
    document.getElementById("totalMovies").textContent = movies.length;
    document.getElementById("favorites").textContent = favorites.length;
    document.getElementById("watched").textContent = watched.length;
    document.getElementById("watchLater").textContent = watchLater.length;
}

document.addEventListener("DOMContentLoaded", loadMovies);



