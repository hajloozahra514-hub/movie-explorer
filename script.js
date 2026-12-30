
let movies = [];
let favorites = [];
let watched = [];
let watchLater = [];
let displayedMovies = [];

let currentMovieList = [];
let currentShowRemove = false;
let currentListType = "";

// Safely display text received from the API
function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function displayValue(value) {
    return value && value !== "N/A" ? value : "Not available";
}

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
            movies.map(async movie => {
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

// Display movies and prepare filters
function displayMovies(movieList, showRemove = false, listType = "") {
    currentMovieList = movieList;
    currentShowRemove = showRemove;
    currentListType = listType;

    const genreFilter = document.getElementById("genreFilter");
    const yearFilter = document.getElementById("yearFilter");
    const ratingFilter = document.getElementById("ratingFilter");

    if (genreFilter) genreFilter.value = "";
    if (yearFilter) yearFilter.value = "";
    if (ratingFilter) ratingFilter.value = "0";

    updateFilterOptions();
    applyMovieFilters();
}

// Create genre filter options
function updateFilterOptions() {
    const genreFilter = document.getElementById("genreFilter");

    if (!genreFilter) return;

    const genres = new Set([
        "Action",
        "Adventure",
        "Animation",
        "Comedy",
        "Crime",
        "Drama",
        "Fantasy",
        "Horror",
        "Mystery",
        "Romance",
        "Sci-Fi",
        "Thriller"
    ]);

    currentMovieList.forEach(movie => {
        if (movie.genre && movie.genre !== "N/A") {
            movie.genre.split(",").forEach(genre => {
                genres.add(genre.trim());
            });
        }
    });

    genreFilter.innerHTML = '<option value="">All Genres</option>';

    [...genres].sort().forEach(genre => {
        const option = document.createElement("option");
        option.value = genre;
        option.textContent = genre;
        genreFilter.appendChild(option);
    });
}

// Apply selected filters
function applyMovieFilters() {
    const genre = document.getElementById("genreFilter")?.value || "";
    const year = document.getElementById("yearFilter")?.value.trim() || "";

    const minimumRating = Number(
        document.getElementById("ratingFilter")?.value || 0
    );

    const filteredMovies = currentMovieList.filter(movie => {
        const movieGenres = (movie.genre || "")
            .split(",")
            .map(item => item.trim());

        const genreMatch = !genre || movieGenres.includes(genre);

        const movieYear = String(movie.year || "").match(/\d{4}/);
        const yearMatch = !year ||
            (movieYear && movieYear[0] === year);

        const rating = parseFloat(movie.rating);
        const ratingMatch = minimumRating === 0 ||
            (!isNaN(rating) && rating >= minimumRating);

        return genreMatch && yearMatch && ratingMatch;
    });

    displayedMovies = filteredMovies;

    renderFilteredMovies(
        filteredMovies,
        currentShowRemove,
        currentListType
    );
}

// Display filtered movie cards
function renderFilteredMovies(movieList, showRemove = false, listType = "") {
    const movieGrid = document.getElementById("movieGrid");

    movieGrid.innerHTML = "";

    if (movieList.length === 0) {
        movieGrid.innerHTML =
            "<p>No movies match the selected filters.</p>";
        return;
    }

    movieList.forEach(movie => {
        const poster = movie.poster && movie.poster !== "N/A"
            ? escapeHtml(movie.poster)
            : "";

        movieGrid.innerHTML += `
            <div class="movie-card">
                ${poster
                    ? `<img src="${poster}" alt="${escapeHtml(movie.title)}">`
                    : `<div class="poster">🎥</div>`
                }

                <div class="movie-info">
                    <h3>${escapeHtml(movie.title)}</h3>
                    <p>${escapeHtml(movie.year)} | ${escapeHtml(movie.genre)}</p>
                    <p>⭐ ${escapeHtml(movie.rating)}</p>

                    <div class="movie-actions">
                        <button onclick='openMovieDetails(${JSON.stringify(movie.id)})'>
                            View Details
                        </button>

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

// Reset all filters
function resetMovieFilters() {
    document.getElementById("genreFilter").value = "";
    document.getElementById("yearFilter").value = "";
    document.getElementById("ratingFilter").value = "0";

    applyMovieFilters();
}

// Open full movie details
async function openMovieDetails(id) {
    const movie = displayedMovies.find(
        item => String(item.id) === String(id)
    );

    if (!movie) {
        alert("Movie not found!");
        return;
    }

    let modal = document.getElementById("movieDetailsModal");

    if (!modal) {
        document.body.insertAdjacentHTML("beforeend", `
            <div id="movieDetailsModal" class="details-modal"
                 onclick="if(event.target === this) closeMovieDetails()">
                <div class="details-content">
                    <button class="details-close"
                            onclick="closeMovieDetails()">×</button>
                    <div id="movieDetailsBody">
                        <p>Loading movie details...</p>
                    </div>
                </div>
            </div>
        `);

        modal = document.getElementById("movieDetailsModal");
    }

    modal.style.display = "flex";
    document.body.style.overflow = "hidden";

    const detailsBody = document.getElementById("movieDetailsBody");
    detailsBody.innerHTML = "<p>Loading movie details...</p>";

    try {
        let details = movie.details;

        if (!details) {
            const response = await fetch(
                `/api/search?title=${encodeURIComponent(movie.title)}`
            );

            if (!response.ok) {
                throw new Error("Could not retrieve movie details");
            }

            details = await response.json();
        }

        if (details.Response !== "True") {
            throw new Error(details.Error || "Movie details not found");
        }

        const poster = details.Poster && details.Poster !== "N/A"
            ? `<img class="details-poster"
                    src="${escapeHtml(details.Poster)}"
                    alt="${escapeHtml(details.Title)}">`
            : "";

        detailsBody.innerHTML = `
            <div class="details-layout">
                ${poster}

                <div class="details-text">
                    <h2>${escapeHtml(details.Title)}</h2>

                    <p class="details-rating">
                        ⭐ IMDb: ${escapeHtml(displayValue(details.imdbRating))}
                    </p>

                    <p><strong>Year:</strong>
                        ${escapeHtml(displayValue(details.Year))}</p>

                    <p><strong>Rated:</strong>
                        ${escapeHtml(displayValue(details.Rated))}</p>

                    <p><strong>Released:</strong>
                        ${escapeHtml(displayValue(details.Released))}</p>

                    <p><strong>Runtime:</strong>
                        ${escapeHtml(displayValue(details.Runtime))}</p>

                    <p><strong>Genre:</strong>
                        ${escapeHtml(displayValue(details.Genre))}</p>

                    <p><strong>Director:</strong>
                        ${escapeHtml(displayValue(details.Director))}</p>

                    <p><strong>Writer:</strong>
                        ${escapeHtml(displayValue(details.Writer))}</p>

                    <p><strong>Actors:</strong>
                        ${escapeHtml(displayValue(details.Actors))}</p>

                    <p><strong>Language:</strong>
                        ${escapeHtml(displayValue(details.Language))}</p>

                    <p><strong>Country:</strong>
                        ${escapeHtml(displayValue(details.Country))}</p>

                    <p><strong>Awards:</strong>
                        ${escapeHtml(displayValue(details.Awards))}</p>

                    <p><strong>IMDb Votes:</strong>
                        ${escapeHtml(displayValue(details.imdbVotes))}</p>

                    <h3>Plot Summary</h3>

                    <p class="details-plot">
                        ${escapeHtml(displayValue(details.Plot))}
                    </p>
                </div>
            </div>
        `;

    } catch (error) {
        console.error("Movie details error:", error);

        detailsBody.innerHTML =
            "<p>Could not load movie details. Please try again.</p>";
    }
}

// Close movie details
function closeMovieDetails() {
    const modal = document.getElementById("movieDetailsModal");

    if (modal) {
        modal.style.display = "none";
    }

    document.body.style.overflow = "";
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
                poster: movie.Poster,
                details: movie
            }]);

        } else {
            displayedMovies = [];
            currentMovieList = [];

            document.getElementById("movieSectionTitle").textContent =
                "Search Results";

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
        item => String(item.id) === String(id)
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
        favorites,
        watched,
        watchLater
    };

    const titles = {
        favorites: "❤️ My Favorites",
        watched: "👁 Watched Movies",
        watchLater: "📌 Watch Later"
    };

    if (!collections[listType]) return;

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

// Close details with Escape key
document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeMovieDetails();
    }
});

document.addEventListener("DOMContentLoaded", loadMovies);