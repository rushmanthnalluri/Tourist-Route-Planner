import datetime
from zoneinfo import ZoneInfo
from typing import Dict, Tuple
from backend.data.weather_service import weather_service
from backend.data.city_context import get_context


class LiveCrowdService:
    def __init__(self):
        # We store the original crowd_probs to allow resetting or consistent updates
        # (snapshotted per city, keyed by city key; Hyderabad is eagerly snapshotted
        # to preserve the historical original_probs/original_ratings attributes)
        default_ctx = get_context("hyderabad")
        self.original_probs = {
            a.id: dict(a.crowd_probs) for a in default_ctx.attractions
        }
        self.original_ratings = {a.id: a.rating for a in default_ctx.attractions}
        self._originals: Dict[str, Tuple[dict, dict]] = {
            default_ctx.info.key: (self.original_probs, self.original_ratings)
        }

    def _originals_for(self, ctx) -> Tuple[dict, dict]:
        key = ctx.info.key
        if key not in self._originals:
            self._originals[key] = (
                {a.id: dict(a.crowd_probs) for a in ctx.attractions},
                {a.id: a.rating for a in ctx.attractions},
            )
        return self._originals[key]

    async def update_live_crowds(self, city: str = "hyderabad"):
        ctx = get_context(city)
        attractions = ctx.attractions
        original_probs, original_ratings = self._originals_for(ctx)

        # 1. Get current time in IST
        ist = ZoneInfo("Asia/Kolkata")
        now = datetime.datetime.now(ist)

        is_weekend = now.weekday() >= 5
        hour = now.hour

        if 6 <= hour < 12:
            time_slot = "morning"
        elif 12 <= hour < 17:
            time_slot = "afternoon"
        else:
            time_slot = "evening"

        # 2. Get live weather
        condition, prob_rain = await weather_service.get_live_weather(city)

        # 3. Compute global modifiers
        weekend_mult = 1.4 if is_weekend else 1.0

        weather_mult_indoor = 1.0
        weather_mult_outdoor = 1.0

        if condition == "rain":
            weather_mult_outdoor = 0.3
            weather_mult_indoor = 1.3
        elif condition == "sunny":
            weather_mult_outdoor = 1.2
            weather_mult_indoor = 0.9

        # 4. Update the city's attractions in place
        avg_crowd = 0.0
        for a in attractions:
            base_prob = original_probs[a.id].get(time_slot, 0.5)

            # Apply modifiers
            mult = weekend_mult
            if a.weather_sensitivity > 0.5:  # mostly outdoor
                mult *= weather_mult_outdoor
            else:
                mult *= weather_mult_indoor

            new_prob = min(0.99, base_prob * mult)

            # Mutate the current timeslot to the new calculated probability
            # We also slightly elevate the other timeslots to reflect a busy day
            for ts in ["morning", "afternoon", "evening"]:
                if ts == time_slot:
                    a.crowd_probs[ts] = round(new_prob, 2)
                else:
                    a.crowd_probs[ts] = round(
                        min(0.99, original_probs[a.id].get(ts, 0.5) * weekend_mult),
                        2,
                    )

            # Mutate live rating
            base_rating = original_ratings[a.id]
            new_rating = base_rating

            if condition == "sunny" and a.weather_sensitivity > 0.5:
                new_rating += 0.2
            elif condition == "rain" and a.weather_sensitivity > 0.5:
                new_rating -= 0.4
            elif condition == "rain" and a.weather_sensitivity <= 0.5:
                new_rating += 0.1

            if new_prob > 0.8:
                new_rating -= 0.1  # Very crowded places drop slightly in rating

            a.rating = round(max(1.0, min(5.0, new_rating)), 1)

            avg_crowd += new_prob

        avg_crowd /= len(attractions)

        day_str = "Weekend" if is_weekend else "Weekday"
        time_str = now.strftime("%I:%M %p")

        if avg_crowd > 0.7:
            status = "High"
        elif avg_crowd > 0.4:
            status = "Moderate"
        else:
            status = "Low"

        return {
            "message": f"Crowds: {status} ({day_str} {time_str}, {condition.capitalize()})",
            "avg_crowd": round(avg_crowd, 2),
            "details": f"Time slot: {time_slot}, Weather: {condition}, Rain Prob: {prob_rain*100}%",
            "weather": condition,
            "time_slot": time_slot,
            "day_type": "weekend" if is_weekend else "weekday",
        }


live_crowd_service = LiveCrowdService()
