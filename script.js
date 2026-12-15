// --- DOM element references ---
let currentUnit = 'C'; // 'C' or 'F'
let lastWeather = null; // remembers the last result
const cityInput = document.getElementById('city-input');
const searchButton = document.getElementById('search-btn');
const errorMessage = document.getElementById('error-message');
const weatherResult = document.getElementById('weather-result');
const cityName = document.getElementById('city-name');
const temperature = document.getElementById('temperature');
const condition = document.getElementById('condition');
const wind = document.getElementById('wind');
const hourlySection = document.getElementById('hourly-section');
const hourlyList = document.getElementById('hourly-list');
const weeklySection = document.getElementById('weekly-section');
const weeklyList = document.getElementById('weekly-list');
const cityChoices = document.getElementById('city-choices');

let lastData = null; //full API result, so you can redraw when the unit changes

// --- Weather codes: text and emoji (WMO codes used by Open-Meteo) ---
const weatherCodes = {
    0: { text: 'Clear sky', icon: '☀️' },
    1: { text: 'Mainly clear', icon: '🌤️' },
    2: { text: 'Partly cloudy', icon: '🌥️' },
    3: { text: 'Overcast', icon: '☁️' },
    45: { text: 'Fog', icon: '🌫️' },
    48: { text: 'Freezing fog', icon: '🌫️' },
    51: { text: 'Light drizzle', icon: '🌦️' },
    53: { text: 'Drizzle', icon: '🌧️' },
    55: { text: 'Heavy drizzle', icon: '🌧️' },
    56: { text: 'Freezing drizzle', icon: '🌧️' },
    57: { text: 'Heavy freezing drizzle', icon: '🌧️' },
    61: { text: 'Light rain', icon: '🌦️' },
    63: { text: 'Rain', icon: '🌧️' },
    65: { text: 'Heavy rain', icon: '🌧️' },
    66: { text: 'Freezing rain', icon: '🌨️' },
    67: { text: 'Heavy freezing rain', icon: '🌨️' },
    71: { text: 'Light snow', icon: '❄️' },
    73: { text: 'Snow', icon: '❄️' },
    75: { text: 'Heavy snow', icon: '🌨️' },
    77: { text: 'Snow grains', icon: '🌨️' },
    80: { text: 'Light rain showers', icon: '🌦️' },
    81: { text: 'Rain showers', icon: '🌧️' },
    82: { text: 'Violent rain showers', icon: '🌧️' },
    85: { text: 'Light snow showers', icon: '🌨️' },
    86: { text: 'Heavy snow showers', icon: '🌨️' },
    95: { text: 'Thunderstorms', icon: '🌩️' },
    96: { text: 'Thunderstorms with hail', icon: '⛈️' },
    99: { text: 'Thunderstorms with heavy hail', icon: '⛈️' }
};

function describeWeather(code) {
    return weatherCodes[code] || {text: 'Unknown conditions', icon: '?'};
}

// --- Helper; fetches a URL and returns the data as JSON ---
async function fetchJson(url, serviceName) {
    let response;

    try {
        response = await fetch(url);
    } catch (error) {
        throw new Error('Network problem. Check your internet connection.');
    }

    if (!response.ok) {
        throw new Error(`The ${serviceName} service is not responding. Try again later.`);
    }

    return response.json();
}

//--- City name: coordinates ---
async function getCoordinates(city) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=5`;
    const data = await fetchJson(url, 'location');

    console.log('Geocoding data', data); // check it in the console (F12)

    // If nothing is found, the API returns no "results"
    if (!data.results || data.results.length === 0) {
        throw new Error(`City "${city}" not found. Check the spelling and try again.`);
    }

    return data.results;
}

// --- Coordinates: current weather ---
async function getWeather(latitude, longitude) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
        `&current=temperature_2m,weather_code,wind_speed_10m` +
        `&hourly=temperature_2m,weather_code,precipitation_probability` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max` +
        `&timezone=auto&forecast_days=7`;
    const data = await fetchJson(url, 'weather');
    console.log('Weather data:', data);

    return data;
}

// --- Show the results ---
function formatTemperature(celsius) {
    if (currentUnit === 'F') {
        const fahrenheit = celsius * 9 / 5 + 32;
        return `${Math.round(fahrenheit)}°F`;
    }
    return `${Math.round(celsius)}°C`;
}

function formatWind(kmh) {
    if (currentUnit === 'F') {
        return `${Math.round(kmh / 1.609)} mph`;
    }
    return `${Math.round(kmh)} km/h`;
}

function describeLocation(location) {
    return [location.name, location.admin1, location.country]
        .filter(Boolean)
        .join(', ');
}

function displayWeather(location, weather) {
    lastWeather = weather;

    const {text, icon} = describeWeather(weather.weather_code);

    cityName.textContent = describeLocation(location);
    temperature.textContent = formatTemperature(weather.temperature_2m);
    condition.textContent = `${icon} ${text}`;
    wind.textContent = `💨 Wind: ${formatWind(weather.wind_speed_10m)}`;

    weatherResult.classList.remove('hidden');
}

function hideResults() {
    weatherResult.classList.add('hidden');
    hourlySection.classList.add('hidden');
    weeklySection.classList.add('hidden');
    lastWeather = null; //new line: forget the old weather results
    lastData = null; // new line: forget the old data
}

function showError(message) {
    errorMessage.textContent = message;
    hideResults();
}

function createSpan(className, text) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
}
function formatHour(timeString) {
    const hour = Number(timeString.slice(11, 13));
    const minutes = timeString.slice(14, 16); // timeString looks like "2026-11-25 T21:00"

    if (currentUnit === 'F') {
        const suffix = hour >= 12 ? 'PM' : 'AM';
        const hour12 = hour % 12 || 12; // 0 becomes 12, 13 becomes 1 and so on
        return `${hour12}:${minutes} ${suffix}`;
    }

    return timeString.slice(11, 16); // 24-hour, like "21:00"
}

function displayHourly(data) {
    const hourly = data.hourly;

    // The API sends hours starting at midnight, so find the current hour first.
    // Times look like "2026-11-25T21:00"; the first 13 characters are date + hour.
    const currentHour = data.current.time.slice(0, 13);
    let start = hourly.time.findIndex(time => time.slice(0, 13) >= currentHour);
    if (start === -1) start = 0;

    hourlyList.innerHTML = '';

    for (let i = start; i < start + 24 && i < hourly.time.length; i++) {
        const { text, icon } = describeWeather(hourly.weather_code[i]);

        const row = document.createElement('div');
        row.className = 'hour-row';

        row.appendChild(createSpan('hour-time', formatHour(hourly.time[i])));
        row.appendChild(createSpan('hour-condition', `${icon} ${text}`));
        row.appendChild(createSpan('hour-rain', `💧${hourly.precipitation_probability[i]}%`));
        row.appendChild(createSpan('hour-temp', formatTemperature(hourly.temperature_2m[i])));

        hourlyList.appendChild(row);
    }

    hourlySection.classList.remove('hidden');
}

// --- Weekly report ---
function formatDay(dateString, index) {
    if (index === 0) return 'Today';

    const [year, month, day] = dateString.split('-').map(Number);
    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString('en-US', {weekday: 'short'});
}

function displayDaily(data) {
    const daily = data.daily;

    weeklyList.innerHTML = '';

    for (let i = 0; i < daily.time.length; i++) {
        const { text, icon } = describeWeather(daily.weather_code[i]);

        const row = document.createElement('div');
        row.className = 'day-row';

        const high = formatTemperature(daily.temperature_2m_max[i]);
        const low = formatTemperature(daily.temperature_2m_min[i]);

        row.appendChild(createSpan('day-name', formatDay(daily.time[i], i)));
        row.appendChild(createSpan('day-condition', `${icon} ${text}`));
        row.appendChild(createSpan('day-temps', `${high} / ${low}`));
        row.appendChild(createSpan('day-wind', `💨 Wind up to ${formatWind(daily.wind_speed_10m_max[i])}`));

        weeklyList.appendChild(row);
    }

    weeklySection.classList.remove('hidden');
}

function hideChoices() {
    cityChoices.classList.add('hidden');
    cityChoices.innerHTML = '';
}

function showChoices(results) {
    hideResults(); // removes the previous city's weather while the user picks
    cityChoices.innerHTML = '';


    const title = document.createElement('p');
    title.textContent = 'Which one did you mean?';
    cityChoices.appendChild(title);

    results.forEach(location => {
        const button = document.createElement('button');
        button.className = 'choice-btn';
        button.textContent = describeLocation(location);

        button.addEventListener('click', () => {
            hideChoices();
            runWithLoading(() => showWeatherFor(location));
        });

        cityChoices.appendChild(button);
    });

    cityChoices.classList.remove('hidden');
}

// Runs any async task with the loading state and the error handling 
async function runWithLoading(task) {
    searchButton.disabled = true;
    searchButton.textContent = 'Loading...';

    try {
        await task();
    } catch (error) {
        console.error('Real error:', error);

        if (error instanceof TypeError) {
            showError('Something went wrong while loading the weather. Please try again.');
        } else {
            showError(error.message);
        }
    } finally {
        searchButton.disabled = false;
        searchButton.textContent = 'Search';
    }
}

// Loads and shows the weather for one chosen location, then saves it
async function showWeatherFor(location) {
    const data = await getWeather(location.latitude, location.longitude);
    lastData = data;
    displayWeather(location, data.current);
    displayHourly(data);
    displayDaily(data);
    localStorage.setItem('lastLocation', JSON.stringify(location));
}

function searchCity() {
    const city = cityInput.value.trim();

    errorMessage.textContent = '';
    hideChoices();

    if (city === '') {
        showError('Please enter a city name.');
        return;
    }

    runWithLoading(async () => {
        const results = await getCoordinates(city);

        if (results.length === 1) {
            await showWeatherFor(results[0]); // only one match: no need to ask
        } else {
            showChoices(results); // several matches: let the user pick
        }
    });
}

// --- Event listeners ---
searchButton.addEventListener('click', searchCity);

cityInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        searchCity();
    }
});

document.querySelectorAll('.unit-btn').forEach(button => {
    button.addEventListener('click', () => {
        currentUnit = button.dataset.unit;
        localStorage.setItem('unit', currentUnit);

        document.querySelectorAll('.unit-btn').forEach(b => b.classList.remove('active'));
        button.classList.add('active');

        if (lastWeather) {
            temperature.textContent = formatTemperature(lastWeather.temperature_2m);
            wind.textContent = `💨 Wind: ${formatWind(lastWeather.wind_speed_10m)}`;
        }
        if (lastData) {
            displayHourly(lastData);
            displayDaily(lastData);
        }
    });
});

// --- Initialization ---
weatherResult.classList.add('hidden'); // hide the results box until there is data

// Restore the saved unit
const savedUnit = localStorage.getItem('unit');
if (savedUnit === 'C' || savedUnit === 'F') {
    currentUnit = savedUnit;
    document.querySelectorAll('.unit-btn').forEach(button => {
        button.classList.toggle('active', button.dataset.unit === currentUnit);
    });
}

// Restore the last chosen location
const savedLocation = localStorage.getItem('lastLocation');
if (savedLocation) {
    try {
        const location = JSON.parse(savedLocation);
        cityInput.value = location.name;
        runWithLoading(() => showWeatherFor(location));
    } catch (error) {
        localStorage.removeItem('lastLocation');
    }
}