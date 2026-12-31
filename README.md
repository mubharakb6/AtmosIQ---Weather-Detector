# AI Weather App
Current weather, search history and an ML prediction of tomorrow's maximum temperature.

## Run (inside this folder)
    python -m venv venv
    venv\Scripts\activate        # Mac/Linux: source venv/bin/activate
    pip install -r requirements.txt
    python manage.py migrate
    python manage.py runserver

Open http://127.0.0.1:8000  (internet needed)
The terminal prints the baseline RMSE and model RMSE for each search.

## Practice tasks
1. Handle API and internet errors with try/except.
2. Add a "Clear history" button.
3. Improve the model until it beats the baseline by more.

Weather data: Open-Meteo.com (free for non-commercial use).
