-- What someone wants from Weather, and what they've been offered.
CREATE TABLE weather_choices (
  account TEXT PRIMARY KEY,
  data    TEXT NOT NULL,             -- WeatherChoices as JSON; `left`: they said to leave the older one as it is
  updated INTEGER NOT NULL
) STRICT;

CREATE TABLE weather_told (
  account TEXT NOT NULL,
  id      TEXT NOT NULL,             -- rain:<place>:<start> | warn:<place>:<warning id>:<level> | base:<place>
  place   TEXT NOT NULL,             -- 'home' or an item id
  kind    TEXT NOT NULL,             -- rain | warn | base
  what    TEXT,                      -- a warning's subject (wind, rain, snow…), so a reissue isn't news
  level   INTEGER,
  offered INTEGER NOT NULL,
  told    INTEGER,                   -- when live said it had taken it; null until then
  until   INTEGER NOT NULL,          -- when the row may go
  PRIMARY KEY (account, id)
) STRICT;
CREATE INDEX weather_told_until ON weather_told (until);

-- Thirty years of days for a tenth of a degree, squeezed. About no one in particular.
CREATE TABLE climate (
  cell TEXT NOT NULL, upto INTEGER NOT NULL,   -- '50.9,0.0' and the last whole year in it
  data TEXT NOT NULL, made INTEGER NOT NULL,
  PRIMARY KEY (cell)
) STRICT;
