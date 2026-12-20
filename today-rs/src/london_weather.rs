//! today/src/london-weather.js and today/public/about/weather-data.js: London's weather for the About page, from
//! Open-Meteo, kept ten minutes in the edge's cache where there is one.
use crate::api::query_string;
use crate::body::response_up_to;
use crate::js::{any, date_now, fetch_global, get, global, headers, object, request as new_request, response, settle, timeout_signal, Body, Ctx, Js};
use crate::json::{self, Obj, Value};
use crate::upstream::fetch_upstream;
use js_sys::{Function, Promise};
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{Request, Response};

/// `londonForecast`
pub fn london_forecast() -> String {
    format!(
        "https://api.open-meteo.com/v1/forecast?{}",
        query_string([
            ("latitude", "51.5072"),
            ("longitude", "-0.1276"),
            ("current", "temperature_2m,weather_code,is_day,wind_speed_10m,wind_gusts_10m"),
            ("hourly", "temperature_2m"),
            ("daily", "temperature_2m_max,temperature_2m_min"),
            ("wind_speed_unit", "kmh"),
            ("timeformat", "unixtime"),
            ("timezone", "Europe/London"),
            ("forecast_days", "2"),
        ])
    )
}

fn get_v<'a>(v: Option<&'a Value>, name: &str) -> Option<&'a Value> {
    v.and_then(|v| v.prop(name))
}

fn or_undefined(v: Option<&Value>) -> Value {
    v.cloned().unwrap_or(Value::Undefined)
}

/// `londonConditions(data, at)`: the weather now and the next two hours' temperatures, or None
pub fn london_conditions(data: &Value, at: f64) -> Option<Value> {
    let data = if data.truthy() { Some(data) } else { None };
    let current = get_v(data, "current");
    let hourly = get_v(data, "hourly");
    let daily = get_v(data, "daily");
    let time = get_v(current, "time").and_then(Value::finite)?;
    let age = at - time;
    let temperature = get_v(current, "temperature_2m").and_then(Value::finite)?;
    let code = get_v(current, "weather_code").and_then(Value::finite).filter(|c| c.trunc() == *c)?;
    let is_day = get_v(current, "is_day").and_then(Value::as_num).filter(|d| *d == 0.0 || *d == 1.0)?;
    if !(-900.0..=2700.0).contains(&age) {
        return None;
    }
    let now = time.max(at);
    let today: i64 = match get_v(daily, "time") {
        Some(Value::Arr(times)) => times.iter().rposition(|t| t.finite().is_some_and(|t| t <= now)).map_or(-1, |i| i as i64),
        _ => -1,
    };
    let mut upcoming = Vec::new();
    if let Some(Value::Arr(times)) = get_v(hourly, "time") {
        let temps = get_v(hourly, "temperature_2m");
        for (index, t) in times.iter().enumerate() {
            let value = match temps {
                Some(Value::Null) | None => Value::Undefined,
                Some(v) => v.index(index as i64),
            };
            if let (Some(t), Some(value)) = (t.finite(), value.finite()) {
                if t > now && t <= now + 2.0 * 86400.0 {
                    let mut o = Obj::new();
                    o.set_str("time", Value::Num(t));
                    o.set_str("temperature", Value::Num(value));
                    upcoming.push(Value::Obj(o));
                }
            }
            if upcoming.len() == 2 {
                break;
            }
        }
    }
    let windy = or_undefined(get_v(current, "wind_speed_10m")).to_number() >= 30.0 || or_undefined(get_v(current, "wind_gusts_10m")).to_number() >= 45.0;
    let of_today = |name: &str| match get_v(daily, name) {
        Some(Value::Null) | None => Value::Null,
        Some(v) => match v.index(today) {
            Value::Undefined | Value::Null => Value::Null,
            v => v,
        },
    };
    let mut o = Obj::new();
    o.set_str("temperature", Value::Num(temperature));
    o.set_str("code", Value::Num(code));
    o.set_str("day", Value::Bool(is_day == 1.0));
    o.set_str("windy", Value::Bool(windy));
    o.set_str("high", of_today("temperature_2m_max"));
    o.set_str("low", of_today("temperature_2m_min"));
    o.set_str("upcoming", Value::Arr(upcoming));
    Some(Value::Obj(o))
}

/// `JSON.parse(body)` (`None` where it throws) and the conditions in it
fn conditions_of(body: Option<&str>) -> Js<Option<Value>> {
    // (JSON.parse(null) is null)
    let data = json::parse(body.unwrap_or("null")).ok_or_else(|| JsValue::from(js_sys::SyntaxError::new("Unexpected end of JSON input")))?;
    Ok(london_conditions(&data, date_now() / 1000.0))
}

/// `londonWeather(request, ctx)`
pub async fn london_weather(request: &Request, ctx: &Ctx) -> Option<Value> {
    let r: Js<Option<Value>> = async {
        let signal = any(&[&request.signal(), &timeout_signal(5000)]);
        let key_url = Url::parse(&request.url()).and_then(|u| u.join("/api/about/weather")).map_err(|_| crate::js::type_error("Invalid URL"))?;
        let key = new_request(key_url.as_str(), &JsValue::UNDEFINED)?;
        let cache = get(&get(&global(), "caches"), "default");
        let cache = cache.is_truthy().then_some(cache);
        if let Some(cache) = &cache {
            let found: Js<Option<Value>> = async {
                let cache_signal = any(&[&signal, &timeout_signal(750)]);
                let c = cache.clone();
                let cached = fetch_upstream(
                    move |u, init| {
                        let m: Function = get(&c, "match").dyn_into().map_err(|_| crate::js::type_error("cache.match is not a function"))?;
                        new_request(u, init).and_then(|r| m.call1(&c, &r))
                    },
                    key.url(),
                    object(&[]),
                    Some(&cache_signal),
                    750.0,
                )
                .await?;
                if !cached.is_truthy() {
                    return Ok(None);
                }
                let cached: Response = cached.dyn_into().map_err(|_| crate::js::type_error("not a Response"))?;
                let Some(body) = response_up_to(&cached, 16.0 * 1024.0, Some(&cache_signal)).await?.filter(|b| !b.is_empty()) else {
                    return Ok(None);
                };
                conditions_of(Some(&body))
            }
            .await;
            if let Ok(Some(forecast)) = found {
                return Ok(Some(forecast));
            }
        }
        if signal.aborted() {
            return Err(signal.reason());
        }
        let init = object(&[
            ("headers", &object(&[("Accept", &JsValue::from_str("application/json")), ("User-Agent", &JsValue::from_str("inflite.ai About"))]).into()),
            ("signal", &signal),
        ]);
        let res: Response = settle(fetch_global(&JsValue::from(london_forecast()), &init)?).await?.dyn_into().map_err(|_| crate::js::type_error("not a Response"))?;
        if !res.ok() {
            crate::js::cancel_body(&res);
            return Ok(None);
        }
        let body = response_up_to(&res, 16.0 * 1024.0, Some(&signal)).await?;
        let forecast = conditions_of(body.as_deref())?;
        if let (Some(_), Some(cache), true) = (&forecast, &cache, ctx.can_wait()) {
            let put: Function = get(cache, "put").dyn_into().map_err(|_| crate::js::type_error("cache.put is not a function"))?;
            let kept = response(Body::Text(body.unwrap_or_default()), 200, None, &headers(&[("Cache-Control", "max-age=600"), ("Content-Type", "application/json")]))?;
            let p = put.call2(cache, &key, &kept)?;
            let catch: Function = get(&p, "catch").dyn_into().map_err(|_| crate::js::type_error("put(...).catch is not a function"))?;
            let quiet = catch.call1(&p, &Closure::once_into_js(|_: JsValue| {}))?;
            ctx.wait_until(quiet.unchecked_ref::<Promise>())?;
        }
        Ok(forecast)
    }
    .await;
    r.ok().flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn forecast_address() {
        assert_eq!(london_forecast(), "https://api.open-meteo.com/v1/forecast?latitude=51.5072&longitude=-0.1276&current=temperature_2m%2Cweather_code%2Cis_day%2Cwind_speed_10m%2Cwind_gusts_10m&hourly=temperature_2m&daily=temperature_2m_max%2Ctemperature_2m_min&wind_speed_unit=kmh&timeformat=unixtime&timezone=Europe%2FLondon&forecast_days=2");
    }

    #[test]
    fn conditions() {
        let data = json::parse(r#"{"current":{"time":1000,"temperature_2m":12.5,"weather_code":3,"is_day":1,"wind_speed_10m":"31"},"hourly":{"time":[900,1100,1200,1300],"temperature_2m":[1,2,"x",4]},"daily":{"time":[0,2000],"temperature_2m_max":[15],"temperature_2m_min":{"0":3}}}"#).unwrap();
        let v = london_conditions(&data, 1000.0).unwrap();
        assert_eq!(json::stringify(&v), r#"{"temperature":12.5,"code":3,"day":true,"windy":true,"high":15,"low":3,"upcoming":[{"time":1100,"temperature":2},{"time":1300,"temperature":4}]}"#);
    }
}
