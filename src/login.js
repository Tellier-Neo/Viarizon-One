// SHA256 implementation for browser
async function sha256(message) {
    const encoder = new TextEncoder();
    const data = encoder.encode(message);
    const hash = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hash));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Credentials hardcodés (hachés en SHA256)
const STORED_CREDENTIALS = {
    // admin:admin123 -> SHA256
    username: "8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918", // admin
    password: "33bc5e49d1df929407da3adf6e5e20570aa07c2edc3157b2498190b605f6f12c"  // BlumeUnicorn25
};

async function checkCredentials(inputUsername, inputPassword) {
    try {
        const encryptedInputPassword = await sha256(inputPassword);
        const encryptedInputUsername = await sha256(inputUsername);
        
        return (encryptedInputUsername === STORED_CREDENTIALS.username && 
                encryptedInputPassword === STORED_CREDENTIALS.password);
    } catch (error) {
        console.error('Erreur lors de la vérification:', error);
        return false;
    }
}

function resetForm() {
    const loginButton = document.getElementById("loginButton");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    
    // Réactiver tous les éléments
    loginButton.disabled = false;
    usernameInput.disabled = false;
    passwordInput.disabled = false;
    
    // Remettre le texte du bouton
    loginButton.textContent = "Se connecter";
    
    // Enlever les classes d'erreur si elles existent
    usernameInput.classList.remove('error');
    passwordInput.classList.remove('error');
}

async function handleLogin() {
    const loginButton = document.getElementById("loginButton");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    
    // Vérifier que les champs ne sont pas vides
    if (!usernameInput.value.trim() || !passwordInput.value.trim()) {
        alert("Veuillez remplir tous les champs");
        resetForm();
        return;
    }
    
    // Désactiver le bouton pendant la vérification
    loginButton.disabled = true;
    loginButton.textContent = "Vérification...";
    
    try {
        const isValid = await checkCredentials(usernameInput.value, passwordInput.value);
        
        if (isValid) {
            loginButton.textContent = "Connexion réussie...";
            // Petite pause pour l'UX
            setTimeout(() => {
                window.location.href = "main.html";
            }, 500);
        } else {
            alert("Identifiants invalides");
            // Vider les champs en cas d'erreur
            passwordInput.value = "";
            usernameInput.focus();
            resetForm();
        }
    } catch (error) {
        console.error('Erreur de connexion:', error);
        alert("Erreur lors de la connexion. Veuillez réessayer.");
        resetForm();
    }
}

function initializeLogin() {
    const loginButton = document.getElementById("loginButton");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    
    if (!loginButton || !usernameInput || !passwordInput) {
        console.error('Éléments de connexion non trouvés');
        return;
    }
    
    // Gestionnaire de clic sur le bouton
    loginButton.addEventListener("click", handleLogin);
    
    // Gestionnaire de touche Entrée sur les champs
    [usernameInput, passwordInput].forEach(input => {
        input.addEventListener("keypress", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                handleLogin();
            }
        });
    });
    
    // S'assurer que le formulaire est dans un état propre au démarrage
    resetForm();
    usernameInput.focus();
}

// Initialisation quand la page est chargée
window.onload = () => {
    initializeLogin();
};