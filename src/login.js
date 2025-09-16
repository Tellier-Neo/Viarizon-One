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
    const encryptedInputPassword = await sha256(inputPassword);
    const encryptedInputUsername = await sha256(inputUsername);
    
    return (encryptedInputUsername === STORED_CREDENTIALS.username && 
            encryptedInputPassword === STORED_CREDENTIALS.password);
}

function checkLoginButton() {
    const loginButton = document.getElementById("loginButton");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");

    loginButton.addEventListener("click", async () => {
        const isValid = await checkCredentials(usernameInput.value, passwordInput.value);
        if (isValid) {
            // Rediriger vers la page principale
            window.location.href = "main.html";
        } else {
            alert("Identifiants invalides");
        }
    });
}

window.onload = () => {
    checkLoginButton();
};