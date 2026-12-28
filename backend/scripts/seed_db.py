"""Seed script to populate exchanges, instruments, expiries, and a demo user."""

from datetime import date

from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models.market import Exchange, Expiry, Instrument
from app.providers.sample_provider import SampleDatasetProvider
from app.repositories.user_repo import UserRepository


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    provider = SampleDatasetProvider()

    try:
        # 1. Exchange
        nse = db.query(Exchange).filter_by(code="NSE").first()
        if not nse:
            nse = Exchange(code="NSE", name="National Stock Exchange", country="India", timezone="Asia/Kolkata")
            db.add(nse)
            db.commit()
            db.refresh(nse)

        # 2. Instruments & Expiries
        for item in provider.list_instruments():
            inst = db.query(Instrument).filter_by(exchange_id=nse.id, symbol=item["symbol"]).first()
            if not inst:
                inst = Instrument(
                    exchange_id=nse.id,
                    symbol=item["symbol"],
                    name=item["name"],
                    instrument_type=item["instrument_type"],
                    sector=item["sector"],
                    lot_size=item["lot_size"],
                    strike_step=item["strike_step"],
                    is_fno_enabled=True,
                )
                db.add(inst)
                db.commit()
                db.refresh(inst)

            for idx, exp_str in enumerate(item["expiries"]):
                exp_date = date.fromisoformat(exp_str)
                existing_exp = db.query(Expiry).filter_by(instrument_id=inst.id, expiry_date=exp_date).first()
                if not existing_exp:
                    db.add(
                        Expiry(
                            instrument_id=inst.id,
                            expiry_date=exp_date,
                            expiry_type="weekly" if idx < 3 else "monthly",
                            is_current=(idx == 0),
                            is_active=True,
                        )
                    )
        db.commit()

        # 3. Demo developer account
        user_repo = UserRepository(db)
        if not user_repo.get_by_email("demo@smartprofit.io"):
            user_repo.create_user(
                email="demo@smartprofit.io",
                full_name="Smart Profit Demo Trader",
                hashed_password=hash_password("SmartProfit@123"),
                role="trader",
            )
            print("Created demo account: demo@smartprofit.io / SmartProfit@123")
        print("Seed completed successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
