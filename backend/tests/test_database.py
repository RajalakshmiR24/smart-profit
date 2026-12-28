from datetime import date

from app.models.market import Exchange, Expiry, Instrument
from app.models.user import User


def test_database_constraints_and_relationships(db_session):
    nse = Exchange(code="NSE", name="National Stock Exchange")
    db_session.add(nse)
    db_session.commit()

    nifty = Instrument(
        exchange_id=nse.id,
        symbol="NIFTY",
        name="NIFTY 50",
        instrument_type="INDEX",
        lot_size=75,
        strike_step=50.0,
    )
    db_session.add(nifty)
    db_session.commit()

    exp = Expiry(instrument_id=nifty.id, expiry_date=date(2027, 1, 7), expiry_type="weekly", is_current=True)
    db_session.add(exp)
    db_session.commit()

    fetched = db_session.query(Instrument).filter_by(symbol="NIFTY").one()
    assert fetched.exchange.code == "NSE"
    assert len(fetched.expiries) == 1
    assert db_session.query(User).count() == 0

