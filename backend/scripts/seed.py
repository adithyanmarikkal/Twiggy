
import json
from pathlib import Path

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import Restaurant, Dish


# Project root/data directory
DATA_DIR = Path(__file__).resolve().parents[2] / "data"


def load_json(filename: str, expected_key: str):
    path = DATA_DIR / filename

    if not path.exists():
        raise FileNotFoundError(f"Dataset not found: {path}")

    with path.open("r", encoding="utf-8") as file:
        data = json.load(file)

    # Support either a JSON array or an object
    # containing the records.
    if isinstance(data, list):
        return data

    if isinstance(data, dict):
        if expected_key in data:
            return data[expected_key]

        if "data" in data:
            return data["data"]

    raise ValueError(f"Unexpected JSON structure in {filename}")


def seed_restaurants(db: Session):
    restaurants = load_json(
        "restaurants.json",
        "restaurants",
    )

    count = 0

    for item in restaurants:
        db.merge(Restaurant(**item))
        count += 1

    db.commit()

    print(f"Imported {count} restaurants")


def seed_dishes(db: Session):
    dishes = load_json(
        "dishes.json",
        "dishes",
    )

    count = 0

    for item in dishes:
        item["allergens"] = item.get("allergens") or []

        if isinstance(item["allergens"], str):
            item["allergens"] = [
                allergen.strip()
                for allergen in item["allergens"].split(";")
                if allergen.strip()
            ]

        db.merge(Dish(**item))
        count += 1

    db.commit()

    print(f"Imported {count} dishes")


def main():
    db = SessionLocal()

    try:
        print("Starting Twiggy dataset import...")

        seed_restaurants(db)
        seed_dishes(db)

        print("Dataset import completed!")

    except Exception as error:
        db.rollback()
        print(f"Import failed: {error}")
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()
