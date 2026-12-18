// Before sign-in the page follows the device theme; a signed-in user's own choice is applied by the AuthProvider
document.documentElement.classList.toggle("dark", window.matchMedia("(prefers-color-scheme: dark)").matches);

// Indirection required by Module Federation: the federation runtime must boot
// before any shared dependency (React, react-dom) is evaluated.
import('./bootstrap');
export {};
