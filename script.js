
// =====================================
// MOVIE EXPLORER - MAIN JAVASCRIPT
// =====================================

let movies = [];
let favorites = [];
let watched = [];
let watchLater = [];

let displayedMovies = [];
let currentMovieList = [];
let currentShowRemove = false;
let currentListType = "";

let ratingMap = {};

let recommendationMovies = [];
let recommendationMode = "personalized";

let collectionSearchText = "";
let collectionSortType = "default";


// =====================================
// HELPER FUNCTIONS
// =====================================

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
    return value && value !== "N/A"
        ? value
        : "Not available";
}

function getMovieRating(movie) {
    return ratingMap[String(movie.id)] ??
        movie.personal_rating ??
        "";
}

function updateMovieRatings() {
    [...movies, ...favorites, ...watched, ...watchLater]
        .forEach(movie => {
            if (movie) {
                movie.personal_rating =
                    ratingMap[String(movie.id)] ?? null;
            }
        });
}


// =====================================
// LOAD DATA
// =====================================

async function loadMovies() {
    try {
        const response = await fetch("/api/movies");

        if (!response.ok) {
            throw new Error("Failed to load movies");
        }

        movies = await response.json();

        await Promise.all([
            loadUserLists(),
            loadPersonalRatings()
        ]);

        updateMovieRatings();

        movies = await Promise.all(
            movies.map(async movie => {
                if (
                    !movie.poster ||
                    movie.poster.includes("placehold.co")
                ) {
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

        updateDashboard();
        showHome();

    } catch (error) {
        console.error("Movie loading error:", error);

        document.getElementById("movieGrid").innerHTML =
            "<p>Could not load movies. Please try again.</p>";
    }
}


// =====================================
// PERSONAL RATINGS
// =====================================

async function loadPersonalRatings() {
    try {
        const response = await fetch("/api/ratings");

        if (!response.ok) {
            throw new Error("Could not load personal ratings");
        }

        const ratings = await response.json();

        ratingMap = {};

        ratings.forEach(item => {
            ratingMap[String(item.movie_id)] =
                item.personal_rating;
        });

    } catch (error) {
        console.error("Rating loading error:", error);
    }
}


async function savePersonalRating(movieId) {
    const select = document.getElementById(
        `personalRating-${movieId}`
    );

    if (!select) return;

    const rating = Number(select.value);

    if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
        alert("Please select a rating between 1 and 10.");
        return;
    }

    try {
        const response = await fetch(
            `/api/ratings/${encodeURIComponent(movieId)}`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    personal_rating: rating
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Could not save rating");
        }

        ratingMap[String(movieId)] = rating;
        updateMovieRatings();

        alert("Your personal rating has been saved!");

        if (recommendationMode === "personalized") {
            refreshRecommendations(false);
        }

    } catch (error) {
        console.error("Rating saving error:", error);
        alert("Could not save your rating. Please try again.");
    }
}


// =====================================
// MOVIE DISPLAY AND FILTERS
// =====================================

function displayMovies(movieList, showRemove = false, listType = "") {
    currentMovieList = [...movieList];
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


function updateFilterOptions() {
    const genreFilter = document.getElementById("genreFilter");

    if (!genreFilter) return;

    const genres = new Set();

    currentMovieList.forEach(movie => {
        if (movie.genre && movie.genre !== "N/A") {
            movie.genre.split(",").forEach(genre => {
                genres.add(genre.trim());
            });
        }
    });

    genreFilter.innerHTML =
        '<option value="">All Genres</option>';

    [...genres].sort().forEach(genre => {
        const option = document.createElement("option");

        option.value = genre;
        option.textContent = genre;

        genreFilter.appendChild(option);
    });
}


function applyMovieFilters() {
    const genre =
        document.getElementById("genreFilter")?.value || "";

    const year =
        document.getElementById("yearFilter")?.value.trim() || "";

    const minimumRating = Number(
        document.getElementById("ratingFilter")?.value || 0
    );

    let filteredMovies = currentMovieList.filter(movie => {
        const genres = (movie.genre || "")
            .split(",")
            .map(item => item.trim());

        const genreMatch =
            !genre || genres.includes(genre);

        const movieYear =
            String(movie.year || "").match(/\d{4}/);

        const yearMatch =
            !year || (movieYear && movieYear[0] === year);

        const rating = parseFloat(movie.rating);

        const ratingMatch =
            minimumRating === 0 ||
            (!isNaN(rating) && rating >= minimumRating);

        return genreMatch && yearMatch && ratingMatch;
    });

    // Search and sort personal collections only
    if (currentListType) {

        const searchText = collectionSearchText.toLowerCase();

        if (searchText) {
            filteredMovies = filteredMovies.filter(movie =>
                (movie.title || "")
                    .toLowerCase()
                    .includes(searchText)
            );
        }

        if (collectionSortType === "title") {
            filteredMovies.sort((a, b) =>
                (a.title || "").localeCompare(b.title || "")
            );

        } else if (collectionSortType === "year") {
            filteredMovies.sort((a, b) =>
                (parseInt(b.year) || 0) -
                (parseInt(a.year) || 0)
            );

        } else if (collectionSortType === "rating") {
            filteredMovies.sort((a, b) =>
                (parseFloat(b.rating) || 0) -
                (parseFloat(a.rating) || 0)
            );
        }
    }

    displayedMovies = filteredMovies;

    renderFilteredMovies(
        filteredMovies,
        currentShowRemove,
        currentListType
    );
}


function resetMovieFilters() {
    const genre = document.getElementById("genreFilter");
    const year = document.getElementById("yearFilter");
    const rating = document.getElementById("ratingFilter");

    if (genre) genre.value = "";
    if (year) year.value = "";
    if (rating) rating.value = "0";

    applyMovieFilters();
}


// =====================================
// PERSONAL COLLECTION SEARCH AND SORT
// =====================================

function applyCollectionTools() {
    collectionSearchText =
        document.getElementById("collectionSearch")?.value || "";

    collectionSortType =
        document.getElementById("collectionSort")?.value || "default";

    applyMovieFilters();
}


function resetCollectionTools() {
    const searchInput =
        document.getElementById("collectionSearch");

    const sortSelect =
        document.getElementById("collectionSort");

    if (searchInput) searchInput.value = "";
    if (sortSelect) sortSelect.value = "default";

    collectionSearchText = "";
    collectionSortType = "default";

    applyMovieFilters();
}


// =====================================
// RENDER MOVIE CARDS
// =====================================

function renderFilteredMovies(
    movieList,
    showRemove = false,
    listType = ""
) {
    const movieGrid = document.getElementById("movieGrid");

    if (!movieGrid) return;

    movieGrid.innerHTML = "";

    if (!movieList || movieList.length === 0) {
        movieGrid.innerHTML =
            "<p>No movies found in this section.</p>";
        return;
    }

    movieList.forEach(movie => {
        const poster =
            movie.poster && movie.poster !== "N/A"
                ? `<img src="${escapeHtml(movie.poster)}"
                        alt="${escapeHtml(movie.title)}">`
                : `<div class="poster">🎥</div>`;

        const personalRating = getMovieRating(movie);

        const ratingOptions = Array.from(
            { length: 10 },
            (_, index) => {
                const value = index + 1;

                return `
                    <option value="${value}"
                        ${Number(personalRating) === value ? "selected" : ""}>
                        ${value}
                    </option>
                `;
            }
        ).join("");

        movieGrid.innerHTML += `
            <div class="movie-card">

                ${poster}

                <div class="movie-info">

                    <h3>${escapeHtml(movie.title)}</h3>

                    <p>
                        ${escapeHtml(movie.year || "N/A")}
                        |
                        ${escapeHtml(movie.genre || "N/A")}
                    </p>

                    <p>
                        ⭐ IMDb: ${escapeHtml(movie.rating || "N/A")}
                    </p>

                    <div class="personal-rating-box">

                        <label>My Personal Rating</label>

                        <select id="personalRating-${escapeHtml(movie.id)}">
                            <option value="">Select rating</option>
                            ${ratingOptions}
                        </select>

                        <button onclick='savePersonalRating(${JSON.stringify(String(movie.id))})'>
                            Save Rating
                        </button>

                        ${personalRating
                ? `<p class="my-rating-value">
                                    My Rating: ${escapeHtml(personalRating)}/10
                                   </p>`
                : ""
            }

                    </div>

                    <div class="movie-actions">

                        <button onclick='openMovieDetails(${JSON.stringify(String(movie.id))})'>
                            View Details
                        </button>

                        ${showRemove
                ? `
                                    <button onclick='removeFromList(
                                        ${JSON.stringify(String(movie.id))},
                                        ${JSON.stringify(listType)}
                                    )'>
                                        Remove
                                    </button>
                                `
                : `
                                    <button onclick='addFavorite(${JSON.stringify(String(movie.id))})'>
                                        Favorite
                                    </button>

                                    <button onclick='addWatched(${JSON.stringify(String(movie.id))})'>
                                        Watched
                                    </button>

                                    <button onclick='addWatchLater(${JSON.stringify(String(movie.id))})'>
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


// =====================================
// MOVIE DETAILS
// =====================================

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
            <div id="movieDetailsModal"
                 class="details-modal"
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

    const detailsBody =
        document.getElementById("movieDetailsBody");

    detailsBody.innerHTML =
        "<p>Loading movie details...</p>";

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
            throw new Error(
                details.Error || "Movie details not found"
            );
        }

        const poster =
            details.Poster && details.Poster !== "N/A"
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
                        ⭐ IMDb:
                        ${escapeHtml(displayValue(details.imdbRating))}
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


function closeMovieDetails() {
    const modal =
        document.getElementById("movieDetailsModal");

    if (modal) {
        modal.style.display = "none";
    }

    document.body.style.overflow = "";
}


// =====================================
// SEARCH MOVIES
// =====================================

async function searchMovie() {
    hideRecommendationsUI();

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
            const movieResult = {
                id: movie.imdbID,
                title: movie.Title,
                year: movie.Year,
                genre: movie.Genre,
                rating: movie.imdbRating,
                poster: movie.Poster,
                details: movie,
                personal_rating:
                    ratingMap[String(movie.imdbID)] ?? null
            };

            document.getElementById("movieSectionTitle").textContent =
                "Search Results";

            displayMovies([movieResult]);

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


// =====================================
// USER COLLECTIONS
// =====================================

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
            throw new Error(result.error || "Could not save movie");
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


async function loadUserLists() {
    try {
        const responses = await Promise.all([
            fetch("/api/lists/favorites"),
            fetch("/api/lists/watched"),
            fetch("/api/lists/watchLater")
        ]);

        if (responses.some(response => !response.ok)) {
            throw new Error("Could not load user lists");
        }

        favorites = await responses[0].json();
        watched = await responses[1].json();
        watchLater = await responses[2].json();

        updateDashboard();

    } catch (error) {
        console.error("List loading error:", error);
    }
}


function showCollection(listType) {
    hideRecommendationsUI();
    document.getElementById("dashboardReports").style.display = "none";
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

    const tools = document.getElementById("collectionTools");

    if (tools) {
        tools.style.display = "flex";
    }

    collectionSearchText = "";
    collectionSortType = "default";

    const searchInput =
        document.getElementById("collectionSearch");

    const sortSelect =
        document.getElementById("collectionSort");

    if (searchInput) searchInput.value = "";
    if (sortSelect) sortSelect.value = "default";

    document.getElementById("movieSectionTitle").textContent =
        titles[listType];

    displayMovies(collections[listType], true, listType);
}


function showHome() {
    hideRecommendationsUI();
    document.getElementById("dashboardReports").style.display = "block";
    document.getElementById("movieSectionTitle").textContent =
        "Popular Movies";

    displayMovies(movies);
}


async function removeFromList(id, listType) {
    try {
        const response = await fetch(
            `/api/lists/${listType}/${encodeURIComponent(id)}`,
            { method: "DELETE" }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Could not remove movie");
        }

        await loadUserLists();
        showCollection(listType);

        alert("Movie removed successfully!");

    } catch (error) {
        console.error("Remove error:", error);
        alert("Could not remove movie.");
    }
}


// =====================================
// DASHBOARD STATISTICS
// =====================================

// =====================================
// DASHBOARD STATISTICS AND REPORTS
// =====================================

async function updateDashboard() {
    try {
        const response = await fetch("/api/dashboard");

        if (!response.ok) {
            throw new Error("Could not load dashboard reports");
        }

        const data = await response.json();
        const stats = data.stats;

        document.getElementById("totalMovies").textContent =
            stats.total_saved;

        document.getElementById("favorites").textContent =
            stats.favorites;

        document.getElementById("watched").textContent =
            stats.watched;

        document.getElementById("watchLater").textContent =
            watchLater.length;

        document.getElementById("unwatchedMovies").textContent =
            stats.unwatched;

        document.getElementById("averageFavoriteRating").textContent =
            stats.average_favorite_rating !== null
                ? `${stats.average_favorite_rating}/10`
                : "-";

        renderGenreChart(data.genre_distribution);
        renderWatchedChart(data.watched_history);

    } catch (error) {
        console.error("Dashboard error:", error);
    }
}


function renderGenreChart(genres) {
    const container = document.getElementById("genreChart");

    if (!container) return;

    if (!genres || genres.length === 0) {
        container.innerHTML = "<p>No genre data available.</p>";
        return;
    }

    const maxCount = Math.max(
        ...genres.map(item => item.count),
        1
    );

    container.innerHTML = genres.map(item => {
        const percentage = (item.count / maxCount) * 100;

        return `
            <div class="chart-row">

                <div class="chart-label">
                    <span>${escapeHtml(item.genre)}</span>
                    <strong>${item.count}</strong>
                </div>

                <div class="chart-track">
                    <div class="chart-bar"
                         style="width: ${percentage}%">
                    </div>
                </div>

            </div>
        `;
    }).join("");
}


function renderWatchedChart(history) {
    const container = document.getElementById("watchedChart");

    if (!container) return;

    if (!history || history.length === 0) {
        container.innerHTML =
            "<p>No watched history available yet.</p>";
        return;
    }

    const maxCount = Math.max(
        ...history.map(item => item.total),
        1
    );

    container.innerHTML = history.map(item => {
        const percentage = (item.total / maxCount) * 100;

        return `
            <div class="chart-row">

                <div class="chart-label">
                    <span>${escapeHtml(item.watched_date)}</span>
                    <strong>${item.total}</strong>
                </div>

                <div class="chart-track">
                    <div class="chart-bar"
                         style="width: ${percentage}%">
                    </div>
                </div>

            </div>
        `;
    }).join("");
}


// =====================================
// SMART RECOMMENDATIONS
// =====================================

function getAllAvailableMovies() {
    const allMovies = [
        ...movies,
        ...favorites,
        ...watched,
        ...watchLater
    ];

    const uniqueMovies = new Map();

    allMovies.forEach(movie => {
        if (movie && movie.id && movie.title) {
            uniqueMovies.set(String(movie.id), movie);
        }
    });

    return [...uniqueMovies.values()];
}


function getMovieGenres(movie) {
    return (movie.genre || "")
        .split(",")
        .map(genre => genre.trim().toLowerCase())
        .filter(Boolean);
}


function getPreferredGenres() {
    const availableMovies = getAllAvailableMovies();
    const genreScores = {};

    availableMovies.forEach(movie => {
        let weight = 0;

        if (favorites.some(item =>
            String(item.id) === String(movie.id)
        )) {
            weight += 3;
        }

        const personalRating = Number(getMovieRating(movie));

        if (personalRating >= 7) {
            weight += personalRating / 2;
        }

        if (weight > 0) {
            getMovieGenres(movie).forEach(genre => {
                genreScores[genre] =
                    (genreScores[genre] || 0) + weight;
            });
        }
    });

    return genreScores;
}


function populateSimilarMovieSelect() {
    const select =
        document.getElementById("similarMovieSelect");

    if (!select) return;

    const availableMovies = getAllAvailableMovies();

    select.innerHTML =
        '<option value="">Choose a movie</option>';

    availableMovies.forEach(movie => {
        const option = document.createElement("option");

        option.value = movie.id;
        option.textContent =
            `${movie.title} (${movie.year || "N/A"})`;

        select.appendChild(option);
    });
}


function showPersonalizedRecommendations() {
    recommendationMode = "personalized";

    const availableMovies = getAllAvailableMovies();
    const preferredGenres = getPreferredGenres();

    const hasPreferences =
        Object.keys(preferredGenres).length > 0;

    recommendationMovies = availableMovies.map(movie => {
        let score = 0;

        getMovieGenres(movie).forEach(genre => {
            score += preferredGenres[genre] || 0;
        });

        const personalRating = Number(getMovieRating(movie));

        if (personalRating >= 7) {
            score += personalRating;
        }

        return {
            ...movie,
            recommendationScore: score
        };
    });

    recommendationMovies.sort((a, b) => {
        if (hasPreferences) {
            return b.recommendationScore - a.recommendationScore;
        }

        return (parseFloat(b.rating) || 0) -
            (parseFloat(a.rating) || 0);
    });

    sortRecommendations();

    document.getElementById("movieSectionTitle").textContent =
        "✨ Personalized Recommendations";

    displayedMovies = recommendationMovies;

    renderFilteredMovies(recommendationMovies);
}


function showSimilarMovies() {
    recommendationMode = "similar";

    const select =
        document.getElementById("similarMovieSelect");

    const selectedId = select?.value;

    if (!selectedId) {
        alert("Please select a movie first.");
        return;
    }

    const availableMovies = getAllAvailableMovies();

    const selectedMovie = availableMovies.find(
        movie => String(movie.id) === String(selectedId)
    );

    if (!selectedMovie) {
        alert("Selected movie could not be found.");
        return;
    }

    const selectedGenres = getMovieGenres(selectedMovie);

    recommendationMovies = availableMovies
        .filter(movie => String(movie.id) !== String(selectedId))
        .map(movie => {
            const genres = getMovieGenres(movie);

            const commonGenres = genres.filter(
                genre => selectedGenres.includes(genre)
            );

            return {
                ...movie,
                recommendationScore: commonGenres.length
            };
        })
        .filter(movie => movie.recommendationScore > 0);

    sortRecommendations();

    document.getElementById("movieSectionTitle").textContent =
        `Movies Similar to ${selectedMovie.title}`;

    displayedMovies = recommendationMovies;

    renderFilteredMovies(recommendationMovies);
}


function sortRecommendations() {
    const sortType =
        document.getElementById("recommendationSort")?.value ||
        "rating";

    if (sortType === "year") {
        recommendationMovies.sort((a, b) => {
            return (parseInt(b.year) || 0) -
                (parseInt(a.year) || 0);
        });

    } else {
        recommendationMovies.sort((a, b) => {
            return (parseFloat(b.rating) || 0) -
                (parseFloat(a.rating) || 0);
        });
    }
}


function refreshRecommendations(updateDisplay = true) {
    sortRecommendations();

    if (updateDisplay) {
        displayedMovies = recommendationMovies;
        renderFilteredMovies(recommendationMovies);
    }
}


function showRecommendations() {
    const controls =
        document.getElementById("recommendationControls");
    const reports = document.getElementById("dashboardReports");

    if (reports) reports.style.display = "none";
    const filters =
        document.querySelector(".filter-section");

    const collectionTools =
        document.getElementById("collectionTools");

    if (controls) controls.style.display = "block";
    if (filters) filters.style.display = "none";
    if (collectionTools) collectionTools.style.display = "none";

    populateSimilarMovieSelect();
    showPersonalizedRecommendations();
}


function hideRecommendationsUI() {
    const controls =
        document.getElementById("recommendationControls");
    const reports = document.getElementById("dashboardReports");

    if (reports) reports.style.display = "block";
    const filters =
        document.querySelector(".filter-section");

    const collectionTools =
        document.getElementById("collectionTools");

    if (controls) controls.style.display = "none";
    if (filters) filters.style.display = "flex";
    if (collectionTools) collectionTools.style.display = "none";
}


// =====================================
// KEYBOARD AND STARTUP
// =====================================

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeMovieDetails();
    }
});

document.addEventListener("DOMContentLoaded", loadMovies);
