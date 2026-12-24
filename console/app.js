/* ===========================
   FIREBASE CONFIGURATION
   ===========================
*/

const firebaseConfig = {
    apiKey: "AIzaSyAT00cUhl_nAqMAwGJDrtti_rl8opyXZV8",
    authDomain: "brickmmoposter.firebaseapp.com",
    databaseURL: "https://brickmmoposter-default-rtdb.firebaseio.com",
    projectId: "brickmmoposter",
    storageBucket: "brickmmoposter.firebasestorage.app",
    messagingSenderId: "836270662076",
    appId: "1:836270662076:web:861e5edd84e39dabd50bb9"
};

/* ===========================
   APPLICATION STATE
   ===========================
*/

const state = {
    user: null,
    posters: [],
    slides: [],
    db: null,
    auth: null,
    storage: null,
    postersListener: null,
    slidesListener: null,
    editingPosterId: null,
    editingSlideId: null
};

/* ===========================
   INITIALIZATION
   ===========================
*/

document.addEventListener("DOMContentLoaded", () => {
    initializeFirebase();
    setupEventListeners();
});

function initializeFirebase() {
    try {
        const app = firebase.initializeApp(firebaseConfig);
        state.auth = firebase.auth(app);
        state.db = firebase.database(app);
        state.storage = firebase.storage(app);

        // Listen for auth state changes
        state.auth.onAuthStateChanged((user) => {
            if (user) {
                state.user = user;
                showDashboard();
                loadPosters();
                loadSlides();
            } else {
                state.user = null;
                showLogin();
            }
        });
    } catch (error) {
        console.error("Firebase initialization error:", error);
        showLoginError("Failed to initialize Firebase");
    }
}

/* ===========================
   UI SWITCHING
   ===========================
*/

function showLogin() {
    document.getElementById("login-screen").style.display = "block";
    document.getElementById("dashboard-screen").style.display = "none";
    document.getElementById("login-email").value = "";
    document.getElementById("login-password").value = "";
    document.getElementById("login-error").style.display = "none";
}

function showDashboard() {
    document.getElementById("login-screen").style.display = "none";
    document.getElementById("dashboard-screen").style.display = "block";
    document.getElementById("user-email").textContent = state.user.email;
}

function switchTab(tabName) {
    // Hide all tabs
    document.getElementById("posters-tab").style.display = "none";
    document.getElementById("slides-tab").style.display = "none";
    document.getElementById("settings-tab").style.display = "none";

    // Show selected tab
    document.getElementById(tabName).style.display = "block";

    // Reset to list pages when switching tabs
    if (tabName === "posters-tab") {
        goToPostersListPage();
    } else if (tabName === "slides-tab") {
        goToSlidesListPage();
    }

    // Update button styles
    document.querySelectorAll(".tablink").forEach(btn => {
        btn.classList.remove("w3-teal");
        btn.classList.add("w3-grey");
    });
    event.target.classList.remove("w3-grey");
    event.target.classList.add("w3-teal");
}

function goToAddPoster() {
    document.getElementById("posters-list-page").style.display = "none";
    document.getElementById("posters-add-page").style.display = "block";
    document.getElementById("poster-name-input").value = "";
    document.getElementById("poster-add-error").style.display = "none";
    document.getElementById("poster-name-input").focus();
}

function goToPostersListPage() {
    document.getElementById("posters-add-page").style.display = "none";
    document.getElementById("posters-edit-page").style.display = "none";
    document.getElementById("posters-list-page").style.display = "block";
}

function goToAddSlide() {
    document.getElementById("slides-list-page").style.display = "none";
    document.getElementById("slides-add-page").style.display = "block";
    document.getElementById("slide-name-input").value = "";
    document.getElementById("slide-image-input").value = "";
    document.getElementById("slide-youtube-input").value = "";
    document.getElementById("slide-poster-select").value = "";
    document.getElementById("slide-add-error").style.display = "none";
    document.getElementById("slide-upload-progress").style.display = "none";
    document.getElementById("image-preview-container").style.display = "none";
    document.getElementById("slide-name-input").focus();
}

function goToSlidesListPage() {
    document.getElementById("slides-add-page").style.display = "none";
    document.getElementById("slides-edit-page").style.display = "none";
    document.getElementById("slides-list-page").style.display = "block";
}

/* ===========================
   EVENT LISTENERS
   ===========================
*/

function setupEventListeners() {
    // Login form
    document.getElementById("login-form").addEventListener("submit", handleLogin);

    // Logout button
    document.getElementById("logout-btn").addEventListener("click", handleLogout);

    // Image preview for add slide
    document.getElementById("slide-image-input").addEventListener("change", function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(event) {
                document.getElementById("image-preview").src = event.target.result;
                document.getElementById("image-preview-container").style.display = "block";
            };
            reader.readAsDataURL(file);
        }
    });

    // Image preview for edit slide
    document.getElementById("edit-slide-image-input").addEventListener("change", function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(event) {
                document.getElementById("edit-new-image-preview-img").src = event.target.result;
                document.getElementById("edit-new-image-preview").style.display = "block";
            };
            reader.readAsDataURL(file);
        }
    });
}

/* ===========================
   AUTHENTICATION
   ===========================
*/

function handleLogin(e) {
    e.preventDefault();

    const email = document.getElementById("login-email").value;
    const password = document.getElementById("login-password").value;

    if (!email || !password) {
        showLoginError("Please enter both email and password");
        return;
    }

    showLoginLoading(true);
    clearLoginError();

    state.auth.signInWithEmailAndPassword(email, password)
        .then(() => {
            showLoginLoading(false);
        })
        .catch((error) => {
            showLoginLoading(false);
            showLoginError(getAuthErrorMessage(error.code));
        });
}

function handleLogout() {
    state.auth.signOut()
        .then(() => {
            if (state.postersListener) {
                state.db.ref("console/posters").off("value", state.postersListener);
            }
            if (state.slidesListener) {
                state.db.ref("console/slides").off("value", state.slidesListener);
            }
        })
        .catch((error) => {
            console.error("Logout error:", error);
        });
}

function getAuthErrorMessage(code) {
    const messages = {
        "auth/invalid-email": "Invalid email address",
        "auth/user-not-found": "No account found with this email",
        "auth/wrong-password": "Incorrect password",
        "auth/too-many-requests": "Too many login attempts. Please try again later.",
        "auth/user-disabled": "This account has been disabled"
    };
    return messages[code] || "Authentication failed. Please try again.";
}

function showLoginError(message) {
    const errorDiv = document.getElementById("login-error");
    errorDiv.textContent = message;
    errorDiv.style.display = "block";
}

function clearLoginError() {
    document.getElementById("login-error").style.display = "none";
}

function showLoginLoading(isLoading) {
    document.getElementById("login-loading").style.display = isLoading ? "block" : "none";
    document.querySelector("#login-form button[type='submit']").disabled = isLoading;
}

/* ===========================
   POSTERS MANAGEMENT
   ===========================
*/

function loadPosters() {
    const ref = state.db.ref("console/posters");

    state.postersListener = ref.on("value",
        (snapshot) => {
            state.posters = [];
            if (snapshot.exists()) {
                snapshot.forEach((child) => {
                    state.posters.push({
                        id: child.key,
                        name: child.val().name || ""
                    });
                });
            }
            renderPosters();
            updateSlidesPosterSelect();
        },
        (error) => {
            console.error("Error loading posters:", error);
        }
    );
}

function addPoster() {
    const name = document.getElementById("poster-name-input").value.trim();
    const youtube = document.getElementById("poster-youtube-input").value.trim();

    const errorDiv = document.getElementById("poster-add-error");
    errorDiv.style.display = "none";

    if (!name) {
        errorDiv.textContent = "Please enter a poster name";
        errorDiv.style.display = "block";
        return;
    }

    const postersRef = state.db.ref("console/posters");
    const newPosterId = postersRef.push().key;

    postersRef.child(newPosterId).set({
        name: name,
        youtube: youtube
    }).then(() => {
        document.getElementById("poster-name-input").value = "";
        document.getElementById("poster-youtube-input").value = "";
        goToPostersListPage();
    }).catch((error) => {
        errorDiv.textContent = "Error adding poster: " + error.message;
        errorDiv.style.display = "block";
    });
}

function deletePoster(posterId) {
    if (confirm("Are you sure you want to delete this poster?")) {
        state.db.ref(`console/posters/${posterId}`).remove()
            .catch((error) => {
                console.error("Error deleting poster:", error);
            });
    }
}

function goToEditPoster(posterId) {
    state.editingPosterId = posterId;
    const poster = state.posters.find(p => p.id === posterId);
    if (!poster) return;

    document.getElementById("posters-list-page").style.display = "none";
    document.getElementById("posters-add-page").style.display = "none";
    document.getElementById("posters-edit-page").style.display = "block";
    document.getElementById("edit-poster-name-input").value = poster.name;
    document.getElementById("edit-poster-youtube-input").value = poster.youtube || "";
    document.getElementById("poster-edit-error").style.display = "none";
    document.getElementById("edit-poster-name-input").focus();
}

function savePoster() {
    const name = document.getElementById("edit-poster-name-input").value.trim();
    const youtube = document.getElementById("edit-poster-youtube-input").value.trim();
    const errorDiv = document.getElementById("poster-edit-error");
    errorDiv.style.display = "none";

    if (!name) {
        errorDiv.textContent = "Please enter a poster name";
        errorDiv.style.display = "block";
        return;
    }

    state.db.ref(`console/posters/${state.editingPosterId}`).update({
        name: name,
        youtube: youtube
    }).then(() => {
        state.editingPosterId = null;
        goToPostersListPage();
    }).catch((error) => {
        errorDiv.textContent = "Error saving poster: " + error.message;
        errorDiv.style.display = "block";
    });
}

function renderPosters() {
    const tbody = document.getElementById("posters-tbody");
    const noMessage = document.getElementById("no-posters-message");

    tbody.innerHTML = "";

    if (state.posters.length === 0) {
        noMessage.style.display = "block";
        return;
    }

    noMessage.style.display = "none";

    state.posters.forEach((poster) => {
        const row = tbody.insertRow();
        row.innerHTML = `
            <td>${escapeHtml(poster.name)}</td>
            <td>
                <button class="w3-button w3-small w3-blue w3-margin-right" onclick="goToEditPoster('${poster.id}')">
                    <i class="fas fa-edit"></i> Edit
                </button>
                <button class="w3-button w3-small w3-red" onclick="deletePoster('${poster.id}')">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </td>
        `;
    });
}

/* ===========================
   SLIDES MANAGEMENT
   ===========================
*/

function loadSlides() {
    const ref = state.db.ref("console/slides");

    state.slidesListener = ref.on("value",
        (snapshot) => {
            state.slides = [];
            if (snapshot.exists()) {
                snapshot.forEach((child) => {
                    state.slides.push({
                        id: child.key,
                        name: child.val().name || "",
                        image: child.val().image || "",
                        youtube: child.val().youtube || "",
                        url: child.val().url || "",
                        poster: child.val().poster || ""
                    });
                });
            }
            renderSlides();
        },
        (error) => {
            console.error("Error loading slides:", error);
        }
    );
}

function addSlide() {
    const name = document.getElementById("slide-name-input").value.trim();
    const imageFile = document.getElementById("slide-image-input").files[0];
    const youtube = document.getElementById("slide-youtube-input").value.trim();
    const url = document.getElementById("slide-url-input").value.trim();
    const poster = document.getElementById("slide-poster-select").value;

    const errorDiv = document.getElementById("slide-add-error");
    errorDiv.style.display = "none";

    if (!name) {
        errorDiv.textContent = "Please enter a slide name";
        errorDiv.style.display = "block";
        return;
    }

    if (!imageFile && !youtube) {
        errorDiv.textContent = "Please upload an image or provide a YouTube URL";
        errorDiv.style.display = "block";
        return;
    }

    if (!poster) {
        errorDiv.textContent = "Please select a poster";
        errorDiv.style.display = "block";
        return;
    }

    // Show progress
    document.getElementById("slide-upload-progress").style.display = "block";
    document.getElementById("add-slide-btn").disabled = true;

    // If no image, save directly with YouTube URL
    if (!imageFile) {
        const slidesRef = state.db.ref("console/slides");
        const newSlideId = slidesRef.push().key;

        slidesRef.child(newSlideId).set({
            name: name,
            image: "",
            youtube: youtube,
            url: url,
            poster: poster
        }).then(() => {
            document.getElementById("slide-upload-progress").style.display = "none";
            document.getElementById("add-slide-btn").disabled = false;
            document.getElementById("slide-name-input").value = "";
            document.getElementById("slide-image-input").value = "";
            document.getElementById("slide-youtube-input").value = "";
            document.getElementById("slide-url-input").value = "";
            document.getElementById("slide-poster-select").value = "";
            document.getElementById("image-preview-container").style.display = "none";
            goToSlidesListPage();
        }).catch((error) => {
            document.getElementById("slide-upload-progress").style.display = "none";
            document.getElementById("add-slide-btn").disabled = false;
            errorDiv.textContent = "Error adding slide: " + error.message;
            errorDiv.style.display = "block";
        });
        return;
    }

    // Upload image to Firebase Storage
    const fileName = `slides/${Date.now()}_${imageFile.name}`;
    const storageRef = state.storage.ref(fileName);

    storageRef.put(imageFile)
        .then((snapshot) => {
            return snapshot.ref.getDownloadURL();
        })
        .then((imageUrl) => {
            // Save slide with image URL
            const slidesRef = state.db.ref("console/slides");
            const newSlideId = slidesRef.push().key;

            return slidesRef.child(newSlideId).set({
                name: name,
                image: imageUrl,
                youtube: youtube,
                url: url,
                poster: poster
            });
        })
        .then(() => {
            document.getElementById("slide-upload-progress").style.display = "none";
            document.getElementById("add-slide-btn").disabled = false;
            document.getElementById("slide-name-input").value = "";
            document.getElementById("slide-image-input").value = "";
            document.getElementById("slide-youtube-input").value = "";
            document.getElementById("slide-url-input").value = "";
            document.getElementById("slide-poster-select").value = "";
            document.getElementById("image-preview-container").style.display = "none";
            goToSlidesListPage();
        })
        .catch((error) => {
            document.getElementById("slide-upload-progress").style.display = "none";
            document.getElementById("add-slide-btn").disabled = false;
            console.error("Storage error details:", error);
            const errorMsg = error.code === "storage/unauthorized" 
                ? "Storage access denied. Please check Firebase Storage rules."
                : error.message || "Error adding slide";
            errorDiv.textContent = "Error adding slide: " + errorMsg;
            errorDiv.style.display = "block";
        });
}

function deleteSlide(slideId) {
    if (confirm("Are you sure you want to delete this slide?")) {
        state.db.ref(`console/slides/${slideId}`).remove()
            .catch((error) => {
                console.error("Error deleting slide:", error);
            });
    }
}

function goToEditSlide(slideId) {
    state.editingSlideId = slideId;
    const slide = state.slides.find(s => s.id === slideId);
    if (!slide) return;

    document.getElementById("slides-list-page").style.display = "none";
    document.getElementById("slides-add-page").style.display = "none";
    document.getElementById("slides-edit-page").style.display = "block";
    document.getElementById("edit-slide-name-input").value = slide.name;
    document.getElementById("edit-image-preview").src = slide.image;
    document.getElementById("edit-image-preview").style.display = slide.image ? "block" : "none";
    document.getElementById("edit-slide-image-input").value = "";
    document.getElementById("edit-slide-youtube-input").value = slide.youtube || "";
    document.getElementById("edit-slide-url-input").value = slide.url || "";
    document.getElementById("edit-new-image-preview").style.display = "none";
    document.getElementById("slide-edit-error").style.display = "none";
    updateEditSlidesPosterSelect(slide.poster);
    document.getElementById("edit-slide-name-input").focus();
}

function saveSlide() {
    const name = document.getElementById("edit-slide-name-input").value.trim();
    const imageFile = document.getElementById("edit-slide-image-input").files[0];
    const youtube = document.getElementById("edit-slide-youtube-input").value.trim();
    const url = document.getElementById("edit-slide-url-input").value.trim();
    const poster = document.getElementById("edit-slide-poster-select").value;

    const errorDiv = document.getElementById("slide-edit-error");
    errorDiv.style.display = "none";

    if (!name) {
        errorDiv.textContent = "Please enter a slide name";
        errorDiv.style.display = "block";
        return;
    }

    if (!poster) {
        errorDiv.textContent = "Please select a poster";
        errorDiv.style.display = "block";
        return;
    }

    // Show progress
    document.getElementById("slide-edit-progress").style.display = "block";
    document.getElementById("save-slide-btn").disabled = true;

    if (imageFile) {
        // Upload new image
        const fileName = `slides/${Date.now()}_${imageFile.name}`;
        const storageRef = state.storage.ref(fileName);

        storageRef.put(imageFile)
            .then((snapshot) => {
                return snapshot.ref.getDownloadURL();
            })
            .then((imageUrl) => {
                return state.db.ref(`console/slides/${state.editingSlideId}`).update({
                    name: name,
                    image: imageUrl,
                    youtube: youtube,
                    url: url,
                    poster: poster
                });
            })
            .then(() => {
                document.getElementById("slide-edit-progress").style.display = "none";
                document.getElementById("save-slide-btn").disabled = false;
                state.editingSlideId = null;
                goToSlidesListPage();
            })
            .catch((error) => {
                document.getElementById("slide-edit-progress").style.display = "none";
                document.getElementById("save-slide-btn").disabled = false;
                console.error("Storage error details:", error);
                const errorMsg = error.code === "storage/unauthorized" 
                    ? "Storage access denied. Please check Firebase Storage rules."
                    : error.message || "Error saving slide";
                errorDiv.textContent = "Error saving slide: " + errorMsg;
                errorDiv.style.display = "block";
            });
    } else {
        // Update without changing image
        state.db.ref(`console/slides/${state.editingSlideId}`).update({
            name: name,
            youtube: youtube,
            url: url,
            poster: poster
        }).then(() => {
            document.getElementById("slide-edit-progress").style.display = "none";
            document.getElementById("save-slide-btn").disabled = false;
            state.editingSlideId = null;
            goToSlidesListPage();
        }).catch((error) => {
            document.getElementById("slide-edit-progress").style.display = "none";
            document.getElementById("save-slide-btn").disabled = false;
            errorDiv.textContent = "Error saving slide: " + error.message;
            errorDiv.style.display = "block";
        });
    }
}

function renderSlides() {
    const tbody = document.getElementById("slides-tbody");
    const noMessage = document.getElementById("no-slides-message");

    tbody.innerHTML = "";

    if (state.slides.length === 0) {
        noMessage.style.display = "block";
        return;
    }

    noMessage.style.display = "none";

    state.slides.forEach((slide) => {
        const row = tbody.insertRow();
        const posterName = state.posters.find(p => p.id === slide.poster)?.name || "Unknown";
        let mediaInfo = "";
        
        if (slide.image) {
            mediaInfo += `<a href="${escapeHtml(slide.image)}" target="_blank" class="w3-text-teal"><i class="fas fa-image"></i> Image</a>`;
        }
        if (slide.youtube) {
            if (mediaInfo) mediaInfo += " | ";
            mediaInfo += `<a href="${escapeHtml(slide.youtube)}" target="_blank" class="w3-text-red"><i class="fas fa-play"></i> YouTube</a>`;
        }
        if (slide.url) {
            if (mediaInfo) mediaInfo += " | ";
            mediaInfo += `<a href="${escapeHtml(slide.url)}" target="_blank" class="w3-text-blue"><i class="fas fa-qrcode"></i> QR</a>`;
        }
        if (!mediaInfo) {
            mediaInfo = '<span class="w3-text-grey">No media</span>';
        }
        
        row.innerHTML = `
            <td>${escapeHtml(slide.name)}</td>
            <td>${escapeHtml(posterName)}</td>
            <td>${mediaInfo}</td>
            <td>
                <button class="w3-button w3-small w3-blue w3-margin-right" onclick="goToEditSlide('${slide.id}')">
                    <i class="fas fa-edit"></i> Edit
                </button>
                <button class="w3-button w3-small w3-red" onclick="deleteSlide('${slide.id}')">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </td>
        `;
    });
}

function updateSlidesPosterSelect() {
    const select = document.getElementById("slide-poster-select");
    const currentValue = select.value;

    select.innerHTML = '<option value="">Select a poster...</option>';

    state.posters.forEach((poster) => {
        const option = document.createElement("option");
        option.value = poster.id;
        option.textContent = poster.name;
        select.appendChild(option);
    });

    select.value = currentValue;
}

function updateEditSlidesPosterSelect(selectedPosterId) {
    const select = document.getElementById("edit-slide-poster-select");
    select.innerHTML = '<option value="">Select a poster...</option>';

    state.posters.forEach((poster) => {
        const option = document.createElement("option");
        option.value = poster.id;
        option.textContent = poster.name;
        select.appendChild(option);
    });

    select.value = selectedPosterId;
}

/* ===========================
   UTILITY FUNCTIONS
   ===========================
*/

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}
