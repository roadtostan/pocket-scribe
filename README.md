# Pocket Scribe

## How can I edit this code?

There are several ways of editing your application.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. 

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## Travel planner configuration

The travel planner works without extra configuration. These optional environment variables let you change the map and routing providers:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_TRAVEL_MAP_TILE_URL` | `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` | Any Leaflet-compatible tile URL. |
| `VITE_TRAVEL_OSRM_URL` | `https://router.project-osrm.org` | OSRM server used for route geometry. |
| `VITE_TRAVEL_OSRM_PROFILE` | `driving` | OSRM profile, such as `driving` or `walking`, depending on the server. |
| `VITE_TRAVEL_ROUTE_MODE` | `osrm` | Set to `straight` to disable routing and always draw straight lines. |
| `VITE_TRAVEL_GEOCODE_URL` | Nominatim (`https://nominatim.openstreetmap.org`) | Optional Nominatim-compatible endpoint. When unset, the built-in Nominatim geocoder is used, with Open-Meteo as a fallback. Both allow browser (CORS) requests without an API key. |

Location search uses Nominatim (throttled to about one request per second) and falls back to Open-Meteo when Nominatim fails or returns no matches. Photon is no longer used because requests to it fail from the hosted origin.

If OSRM is unavailable, the map falls back to dashed straight lines. The public OSRM demo server has usage limits, so use your own server for heavy usage.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS
