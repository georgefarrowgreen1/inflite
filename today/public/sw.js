// InFlite's root service worker (scope /, spec §11.4): this phone's one push subscription for InFlite, every app's
// notifications shown here and tapped open in the one window, the Home Screen icon's badge, Chat's delivered tick, and a
// copy of Today's own files, so it opens at once, and with no network (below). Never any of your day kept here (the
// page keeps its own copy, per account, and forgets it when you sign out). Chats and the apps beside it
// (/chats/, /fitness/, …) have workers of their own, for their own files only: none of them holds a subscription. Each app
// that's a module of Today's page (One roof, spec §8.2, D10; stages 2–4, s24-contracts §8: Weather, Markets, Fitness,
// Mail, by their switches) has its page at /<app>/ be Today's, and its module's files kept here when the page asks, so it
// opens offline too. Chats (stage 3) the same, by ROOF_CHATS.

// The apps that can be modules (one list: s24 §8): name, and the host of its own address (an address there is made the
// hub's path for a notification). Stage 3 adds chats (Chat's pushes still say app "chat", below).
const MODS = { hive:{name:"Hive",host:"inflite"}, calendar:{name:"Calendar",host:"inflite"}, notes:{name:"Notes",host:"inflite"}, people:{name:"People",host:"inflite"}, weather: { name: "Weather", host: "weather" }, markets: { name: "Markets", host: "finance" }, fitness: { name: "Fitness", host: "fitness" }, mail: { name: "Mail", host: "email" }, chats: { name: "Chats", host: "chat" } };
const MOD_APPS = Object.keys(MODS);
// (Chats' exceptions, stage 3: /chats/?engine=1 is milestone 1's engine, framed by Today, and /chats/in/ Chat's own page
// for signing in and keys; neither is ever the framework, nor answered here)
const engineAt = (u) => u.pathname.startsWith("/chats/") && u.searchParams.has("engine");

// ---- Today's own files, kept: Today opens at once, from them ----
// Today's page and files come from what's kept here whenever they're all there, so it opens at once, on a weak signal or
// none. Each worker reads the immutable cache it installed. The browser keeps
// the previous worker active if any asset fails validation or storage is full.
const SHELL = "today-app-4";
const RELEASE = "8.17.1";
const INTEGRITY = {"/":"sha256-wnfJioZb+NnQNv40G8xDc0daTpUFPeyyqwsFq6Q5r2g=","/roof/logo.js":"sha256-TcwQ3YlvMBS5EGunllc27QyYagz8TDgK0PlQF+p+Ye0=","/logo/porcelain-light.svg":"sha256-tLKuP/oulfVcFij60CUsQ0YDXD0q3UtAz3exRAU+Q5s=","/logo/porcelain-dark.svg":"sha256-i18l+C8n9mzA0ywwQtYmYwbl6sGwt+Yq7NHYNqrzJXQ=","/logo/daybreak-light.svg":"sha256-p7usfAhM/VEsYsHfz+ajpYsDofkVhlQDmpBJwUuwWso=","/logo/daybreak-dark.svg":"sha256-43hXa3+FnG2lFGxKux3kmD3Lr6BDu4YcLNqPIq4nk9I=","/logo/petal-light.svg":"sha256-hLO1+zNrfUCudZ7PNkWoDqxjlyWRWH8jgoItti4bzgs=","/logo/petal-dark.svg":"sha256-airwI8Q/mrVWc9w4X8yvp45Qd8IblYpaY1jQXc9N/c0=","/settings-index.js":"sha256-TWoJ/KCp0W2OqcGLdUmrk1ugBgV2RcQd/+e19hQTlqg=","/settings-service.js":"sha256-8TxF4h8M9VTy9kWvw1zET6WS6hfW6txUS7F1oFxDon8=","/settings-panel.js":"sha256-PRoyF3rixWwH7R8YOGgvmXzSxVmW1nZ5bqDcjSjQZ/I=","/roof/wallpaper.js":"sha256-U9BBvmk6mkoOBOi5V4TkEaiKBMwT8h2iu+dNLvhP/48=","/roof/bubbles.js":"sha256-1CD/wZCY0HXXU6qflWAgRCIZ0VI4HEtHb6jsLm7Chj0=","/roof/bubble-colours.js":"sha256-HYlA1tMIpLgsFYMQ/+vDLOVLklkYAH0NF8TyXzFhPhs=","/roof/bubble-surface.js":"sha256-9kRiOoFBlzNvemi8mog1S4CwsoLjN7sC18QgznZKUxc=","/roof/bubble-motion.js":"sha256-6WDMftOYp0/xDxJxr2dgAHWO1TJY4ot/5BG6nLWMIr4=","/roof/refractor.js":"sha256-0X4uhb+8cuykcL4PumB1X3z36EtuUvdsLL+FFZN2Na8=","/roof/orb-refraction.js":"sha256-xstlJZM8HBgQwPKLkWXlLoDVZhq/a3LSfziBvXFEb0s=","/roof/refractor-map.svg":"sha256-mPzEhH76V3AKblq0OVwcZvkQ3CAs7WdIbEH5a/uUYNw=","/app.js":"sha256-vJm/uuve1phl96fxZVA3GHDQS98tMhNGNWJldqjXxlo=","/cards.js":"sha256-8qHjAK0Mr7V5r86NVJUQsGmpYswrr/QAy4GC0Kuq/H8=","/day.js":"sha256-7IGVbx0iF19CHXMaT4oUeU8n+rNIzvkbS0j2BjstrAw=","/trip.js":"sha256-cm5+K/+pQb6yFyN5W3RNyo9MN8boUqyBy9T45ZuBHzc=","/mailday.js":"sha256-DQh/dsF5l9J+x4yXPNbBuUCr5QSyLcKUc3OWLJz/rMU=","/apps.js":"sha256-71u5F562iEusvR2Xl23fPARJ5jMs9ZjwboJvzhbsP6U=","/you.js":"sha256-IGaPi6FxDd7lm0G4EJnwRflB7jGq1f4t0r8PuupSBzE=","/settings-account.js":"sha256-T1LsCiRYKZpPQALS5tpdxRNr1MQcNcvOToy01fj43lo=","/swipe.js":"sha256-kcDrJ7jOZ6pBTOt9ennA2rmBr2oYkmOTSO+Xsk1i0qE=","/wxicons.js":"sha256-6TTiEF2XDkNrqy19gWz2m0UaelpP9yJGqx3GhEgHo8g=","/app.css":"sha256-gZNWNd36TrcSD4v+4MtMtVKek04bfUlyc+AmZt79+pU=","/day.css":"sha256-gg9gNapCqje2hDBhhu54XBdlfm9IYQkRW0z2PDGJESQ=","/theme.js":"sha256-UDRC7NQTQk1oM2EaQB0h31URbpkL+J3HvsDna2EA1fI=","/fade.js":"sha256-1pgroYvSt0QEYQEjE8UXW6kHnmKUwB/o0nQRmcls1kM=","/mailhost.js":"sha256-vEqxpYw0AznzaXChyjWAt4TgTrT2yD0eqEdJbUm25Ko=","/manifest.webmanifest":"sha256-rv2hkt+0inVoy1TPf9f2QQBxB1sedRCIkRCOpKnnN+g=","/icon.svg":"sha256-etQK3NWM0hIRti6h3V95sTWB9WYEEXNN/L+bbTLYBkw=","/inflite.svg":"sha256-etQK3NWM0hIRti6h3V95sTWB9WYEEXNN/L+bbTLYBkw=","/icon-180.png":"sha256-r6cJpJ36ODaGXHUfsLF6TxWwB2+UMJh+gFXORc5haTE=","/icon-192.png":"sha256-aoHHVnW8gXa8qsYgdOuDlP9GV5XlYkdXyty8N2vZ63I=","/apps/chat.svg":"sha256-BKjK7Vb/dIq3uaDS0zzIhc+DUQiKN8dhARxcaJI/Jeo=","/apps/weather.svg":"sha256-Mfwc5OH4F6BLd/7oUJGzE93BUHpdA9pP8ngJdHx/4GE=","/apps/fitness.svg":"sha256-VlNGMAn3otDsh1+9awQcPVPo6zJd1RsrjxIg77b5Kxs=","/apps/markets.svg":"sha256-4dyxemkVGBiXsY+ZsgoVjcpcte0/7F2HyXpiUBYASMU=","/opening-opal.webp":"sha256-ZEgWNAud4ab/e+ZWOBnyzu7UBBdgC+Sk8PDFeMTGCbg=","/about/gfg.svg":"sha256-mzGgjbwyUwSefIT8ZkxdD9AV8YJc7fkcqXu1R2vLM0U=","/settings-about.js":"sha256-Ye3/jDsVWHRuS7APoX1EdBBImy4DT5PO9qg2yUnIib8=","/settings-documents.js":"sha256-CiqPlVesmjnGtkjC30nuqLNwDReU00+SL3cZseCqgxI=","/contact/form.js":"sha256-pF/2ajaWwZsUTYuYV56XfSJiKNeRDuPHyCmJZnAFpZ0=","/mailcard.js":"sha256-+VPaq4bIWssS+Yv+f6HCrtRPB4Pg4LkHf7WNrcWZvrY=","/mailnotify.js":"sha256-iOgamd/qrWTV5MeHURCYFyBhqC55VpokKszmM4oKBkU=","/layout.js":"sha256-o9clw8op61btcLge1rJH+rPTVjekzfNyhpbIAU29ZGs=","/roof/requests.js":"sha256-yTggrsgNggVQAH6h4t6rCz+gHJ0rdTLGUovPHPTPmrg=","/roof/tasks.js":"sha256-CjjXb6azcBah/4tTJx0ZmBEg3CDEr41MH5eePTtkpZc=","/roof/screens.js":"sha256-gysXZdG/UEokQ5wq+Bpy73cKbFFg7P7H+XNHXxnWGbk=","/roof/preload.js":"sha256-DbmreShR+z+SsDaWDNKEusMP7ZzdnJs3+Gs3glddrXU=","/roof/performance.js":"sha256-lwZSZAyRicj3wFKyapwZxIV+V0giaKyHBxI/laHGw+0=","/roof/restore.js":"sha256-7XJ6nIf0+k1i+bvn6kuF0IbzTZsIMxI9B0POqY4p3XY=","/apps/mail.svg":"sha256-w4vn8W2oXr5QruwVKsPwf9Uk5IirJ9T0uI42N82mHwo=","/apps/calendar.svg":"sha256-eh01duf6sxHmV6EN5+v6ZP9peqNhkJwO/gtO/pEs4jo=","/apps/notes.svg":"sha256-seYdLyqudAasluduDPSjlzGfMEbYgDXRkJSe8qf46Pc=","/apps/people.svg":"sha256-3uobxt8KAFctxXqE8ISl58YMRLl7e7DrSAj+gCZgD+s=","/hive.svg":"sha256-bg8Yr7YxLWdp59qvLhNAFv0CppBEcR33vRVSzhWTtqI=","/apps/files.svg":"sha256-PfzqUjLUMxUqrant59CzjASYlTgFnCT62cY7I3sAm44=","/roof/frame.js":"sha256-cui01jp0zLYOEUzImyCmzZDuROdneEJdCi4zJQzTei8=","/roof/router.js":"sha256-imzmXE/nCEoeGKcD/FFGLa/hhrwh7zl3bnWXP1lFS+E=","/roof/header.js":"sha256-AUQHd5DafD7P/WZO/s50G3XM/jIRQDzQssuN5dqkmhk=","/roof/tabs.js":"sha256-IivWCP4GwBspuKYTPwd6OluyiglzP6B/moOPu9+B3Xg=","/roof/sheet.js":"sha256-uI/UD0MAinkeWUlOvEA9HnYfozI/OBgKAd5ckoAs7QI=","/roof/toast.js":"sha256-ylxXxKBtLTJJE2CbZK/8rS2xVro+49qZ+3ksmxoNY/E=","/roof/ui.js":"sha256-uTBP+vk9iNwGMcY9scgTJu9tuCx2Nxub5SbLL4n0p2U=","/roof/search.js":"sha256-8qohReFCqNhd89L/68i2zz1LS9ZdREsvUG/q9qOSLBg=","/roof/search-intent.js":"sha256-bYMDVN3pjj2setCQK8r/7zOXNQWvsDq+KNccfZhnroc=","/roof/search-render.js":"sha256-/hcJdjrQMM9pAKlI3oxxXLjVL5Uw0xskka/bD1zzek4=","/roof/send.js":"sha256-GwtSpYaW/z9z7M+Bpd0WMzQ+EuR2iVzaKH7lPksOxyU=","/roof/modules.js":"sha256-+NMYAp41DyZt8gYFlcZj9xEhmvK29IjRJctZoxCuLqU=","/roof/connectors.js":"sha256-wFwT3YDPFawyKVERDBe0KIoofEDF8CAd8jkEAxXFMeo=","/roof/weather-summary.js":"sha256-CuJjaa8nn2tOm3f89RzcXULVBAVi/wQ7vZtOnKqa61I=","/roof/roof.css":"sha256-xnH1LRnf5Rj/SBsSsXxWkH02z4A4xn8kSq4+ic11UZc=","/roof/controls.css":"sha256-E6jmmZy3dZPRIz3PwtRWNFBRzQgN9Lu3wa+6Rv8pwwk=","/bell.js":"sha256-/C0EcIwBVA7Nr773884w6IldytGLp6ZoqaqZ2vTqtDA=","/roof/connected-model.js":"sha256-ecwbckV2unw6/xD9F8xmFh0BZUx+XieAcAyJpoWXL2g=","/roof/hive-writing.js":"sha256-dbsGTN9wGPs7xloucUrY7vsKUkOMxVaknQ7DKEwIG/c=","/roof/connected.js":"sha256-nImYeh7OTT0DhNn56ytDl0BRJtaj+YxnPlnIXEPhvkE=","/roof/launcher-model.js":"sha256-QSpvUT1YkPtwFFaPipSlEi7K10E5TnftOiJxhCV+keE=","/roof/launcher-motion.js":"sha256-Y0eHSz80Oxlz04R0GO8qIXQ6yPrReMjEK1bJMlAvILc=","/roof/launcher-input.js":"sha256-JHH/7GpKijxgf5Y85hOzEyYbfHG988FOU8d+3BbSQjM=","/roof/security-module.js":"sha256-Q/fVcGkL6+MBIlQ/Dp39VuB+2WGFz7laNLPqN8gEHAg=","/roof/security-client.js":"sha256-05zNsYYB+boYDvmlwwaB+4AmbWA34soft/uwGCDk3Dg=","/roof/life410.js":"sha256-Z0ZZxRgX21A1nnavG1PZX3AEsfiIJ8u1wc6xM52Y4wo=","/roof/system350.js":"sha256-HqZmr4FXL1AOfNsk++UO33qOajlctGW3Gza/kSEHxU8=","/roof/system-client.js":"sha256-OQ1kh1C5A10KBZ8w/X0RR2Ho8nkgdsGYc+v74GEJxy0=","/roof/actions-store.js":"sha256-/8am8UAqzQ3zXVAPGT0XJFQIE0n6K7RGYWPYH+xM9Wo=","/roof/actions-ui.js":"sha256-5ws5w0BeICdMam8rOADicxlQoiDTmZTtmgvoESPI3/I=","/roof/device-id.js":"sha256-IR5VvRMsr+X3N1Zb4e8RiZ7NvsnyhoPjyv+yLwtOpFQ=","/roof/devices-ui.js":"sha256-eROgeCinAC2nA5PlUOABFlQGAwoteTl7zyMIQbSyOqs=","/roof/discovery350.js":"sha256-gQmsn1g7IrceTwfJLYmHm3Uo7/meRZeGhY6dhZxdRX4=","/roof/search-file.js":"sha256-eHWcbPhMQnLutHbFY/bbgEwJ0xpAfKORhgQBf6I8GK4=","/roof/files-viewer350.js":"sha256-1RpLZLV/KAorzdSq74uyxE+Vq7N3ICrYEF15Qtp3pJE=","/roof/files-recovery350.js":"sha256-sDCo5eQwdo90ZiWh/eCbTzdiDXmqYSilhDPB/nwFm5A=","/roof/continuity.js":"sha256-Swe12i0T4rCxZbBLbd0dyLzjJvwtWMbmegOot0DrvRY=","/roof/offline-store.js":"sha256-WIC4Xc3vJOOVwqNBCDsQcjvkwRSgZWIwH8BXWmBqrLo=","/roof/offline-prefs.js":"sha256-06AGWiYmk8dlDyk2Atq5cunTTZK0AIkyONuA2KW6dVk=","/roof/ride-overview.js":"sha256-6kBGp0FSr2jikosjb6yzRcY7wAF1/RgDDSjDW7f0Pek=","/roof/files-history.js":"sha256-TnkznWNpfxIYxHSdjLowMYs3JtCz+/arumjjkWyXues=","/roof/upload-parts.js":"sha256-H7aprlsJ7DxH6ACTx+X+didCwlKGVGmNFmqtJRmss2I=","/roof/workspace.js":"sha256-L8JP0YjR5G3BkqxbTDKS9sfVK3ovEwjzlXVOOAVeXZY=","/roof/workspace-view.js":"sha256-1OJUSawIcXBlAGOIy+gsRePMwakYNFz9EFbpkkIjoqE=","/roof/workspace-catalog.js":"sha256-WJfW+9HW59yON/BY5l65C/g2rcAESAlKDcbN2kfXhQQ=","/roof/workspace-windows.js":"sha256-bXKFq8oTI+QISr84eIif7pqwY6FHOSOHiH4khlewcfY=","/roof/workspace-commands.js":"sha256-Z8RVGvxm5UgvP0IQQXF5Ql95J+i8GVw5iOQ1oCKZoBA=","/roof/workspace-files.js":"sha256-LG2x7cNIK5g9I+BCO74WsDfmIFcRLnEODP0KAZJ4Sww=","/roof/files-service.js":"sha256-HtOOuS6lvTotXbYhCXVq3+AD+zCzCejfI761wuuDDLw=","/roof/files-apps.js":"sha256-FpqGPDHXQ1UjAw6R/nIzkniBMqrqQRwvTVUGZQ8QMl0=","/roof/files-metadata.js":"sha256-+Q5kjaVcfr/VUXlNFyVe2NzBpdxmUQT0Iet9arM5KSM=","/roof/files-location.js":"sha256-zOz5OWfJc9UlhVzJlxInH4q9W87kUGZtKGo4cnmXUD4=","/roof/files-drive.js":"sha256-q/1iiKA4ZceXabIqKIuWCtLfp/XUi9H6cqMnNfr3oVE=","/roof/files-explorer.js":"sha256-wFX970pfCBKkuXML1Y798UU1jJoOy9v9EcAwZHoWCZ4=","/roof/files-view.js":"sha256-4XMqCgqRZIyHRUGhhPeZ+KvqOMRWYnWe2u+cJ36Lk88=","/roof/files-dialogs.js":"sha256-Gv4e0v33AfKhvBy8KzrY777S35NE0wZ+kObNhJ4Exeg=","/roof/workspace-activity.js":"sha256-NxdVhKGi2zhhIAJbRL/KyquIUHzTX4t96JzJZ3OmRQY=","/roof/workspace-activity-state.js":"sha256-VDRhWqUjsEEnixPJa0nXDmP/zfze016Fz085zpEAxWg=","/roof/workspace-recovery.js":"sha256-ZJVQp8E/YZ2InslVVrB0FkPqyjzQ0XfGfn3dVsjMXdM=","/roof/workspace-recovery-view.js":"sha256-0rks0LKRB6uDxqqe7LPOp+U9X8KDSbLRpD7Lv+EV57g=","/roof/connection.js":"sha256-RX5XBm3VboVALS5xSfU2L/bN4wpN2ZTz1BbVY7mHBO8=","/roof/handoffs.js":"sha256-pzpiAcQJMy8XN5EazzQzzGNIT9C3f/axHnGD5e/ItsE=","/roof/launcher.css":"sha256-VA4w3WizEOYs/bzyPayeiN8txnixFboP/Rm3B1AwDKg=","/roof/security-module.css":"sha256-0zy+/+33FtBaSv7Gd+EG8L+YC5OlWbvRAB9M0YIT0rg=","/roof/life410.css":"sha256-nlF3IyrPUbsq/qaWuY6pxvg60iRZbRcfGOJ6uEzv09g=","/roof/system350.css":"sha256-ZHD3TBv6LgdvNjC63cj3+j8Jbr8Hjj7emLA79zsFe6k=","/roof/files-viewer350.css":"sha256-vKCx5d5CesnShSfdGFfPkE3IaFpD0fOPQAyGxAKf9K4=","/roof/workspace.css":"sha256-prCLaVqkl7ibMgnwhIMkKvgKQZsosxavMfs+GIQIJ1I=","/roof/workspace-commands.css":"sha256-MKk7M+jjN+ofqs1SUBC6R21pdq77DOoQNvsdsRliYuY=","/roof/workspace-files.css":"sha256-x2m4F5sFR9bJH6uLEgxR4nL0FWY2ByzYXJjh93PW5SM=","/roof/files-view.css":"sha256-zMwl2Ysy1z4q+yGRVf/hZDgvdUi0c9QJnf/cx5ql+oI=","/roof/files-dialogs.css":"sha256-ThAIBRxjK8OQDSXrwz9cHYaoagz8VXXkY+YhD+I0njg=","/roof/workspace-activity.css":"sha256-11zlVVYJjVmjVte0owsfT68MdYwcX8vtcnlFvaiurN8=","/roof/workspace-recovery.css":"sha256-UiYgD/6qE7OziFEgEx6Kf17t8HKizsmtQc2n3x/FcOo=","/organise/releases/4.38.2/store.js":"sha256-DXn5NB18f777B2owuZu2ZABPfUVBw3CmO2t27NVu8Hw=","/os.webmanifest":"sha256-nFZ6HpMSYkPunUC7DXJWGK80k0oc3WoP5kFhCrJHMkU="};
const releaseCache = "inflite-shell-set-" + RELEASE;
const FILES = ["/", "/roof/logo.js", "/logo/porcelain-light.svg", "/logo/porcelain-dark.svg", "/logo/daybreak-light.svg", "/logo/daybreak-dark.svg", "/logo/petal-light.svg", "/logo/petal-dark.svg", "/settings-index.js", "/settings-service.js", "/settings-panel.js", "/roof/wallpaper.js", "/roof/bubbles.js", "/roof/bubble-colours.js", "/roof/bubble-surface.js", "/roof/bubble-motion.js", "/roof/refractor.js", "/roof/orb-refraction.js", "/roof/refractor-map.svg", "/app.js", "/cards.js", "/day.js", "/trip.js", "/mailday.js", "/apps.js", "/you.js", "/settings-account.js", "/swipe.js", "/wxicons.js", "/app.css", "/day.css", "/theme.js", "/fade.js", "/mailhost.js", "/manifest.webmanifest", "/icon.svg", "/inflite.svg", "/icon-180.png", "/icon-192.png", "/apps/chat.svg", "/apps/weather.svg", "/apps/fitness.svg", "/apps/markets.svg",
  "/opening-opal.webp", "/about/gfg.svg", "/settings-about.js", "/settings-documents.js", "/contact/form.js", "/mailcard.js", "/mailnotify.js", "/layout.js", "/roof/requests.js", "/roof/tasks.js", "/roof/screens.js", "/roof/preload.js", "/roof/performance.js", "/roof/restore.js", "/apps/mail.svg", "/apps/calendar.svg", "/apps/notes.svg", "/apps/people.svg","/hive.svg", "/apps/files.svg",
  "/roof/frame.js", "/roof/router.js", "/roof/header.js", "/roof/tabs.js", "/roof/sheet.js", "/roof/toast.js", "/roof/ui.js", "/roof/search.js", "/roof/search-intent.js", "/roof/search-render.js", "/roof/send.js", "/roof/modules.js", "/roof/connectors.js", "/roof/weather-summary.js", "/roof/roof.css", "/roof/controls.css", "/bell.js"];
const OS_FILES = ["/roof/connected-model.js","/roof/hive-writing.js","/roof/connected.js","/roof/launcher-model.js","/roof/launcher-motion.js","/roof/launcher-input.js","/roof/security-module.js","/roof/security-client.js","/roof/life410.js","/roof/system350.js","/roof/system-client.js","/roof/actions-store.js","/roof/actions-ui.js","/roof/device-id.js","/roof/devices-ui.js","/roof/discovery350.js","/roof/search-file.js","/roof/files-viewer350.js","/roof/files-recovery350.js","/roof/continuity.js","/roof/offline-store.js","/roof/offline-prefs.js","/roof/ride-overview.js","/roof/files-history.js","/roof/upload-parts.js","/roof/workspace.js","/roof/workspace-view.js","/roof/workspace-catalog.js","/roof/workspace-windows.js","/roof/workspace-commands.js","/roof/workspace-files.js","/roof/files-service.js","/roof/files-apps.js","/roof/files-metadata.js","/roof/files-location.js","/roof/files-drive.js","/roof/files-explorer.js","/roof/files-view.js","/roof/files-dialogs.js","/roof/workspace-activity.js","/roof/workspace-activity-state.js","/roof/workspace-recovery.js","/roof/workspace-recovery-view.js","/roof/connection.js","/roof/handoffs.js","/roof/launcher.css","/roof/security-module.css","/roof/life410.css","/roof/system350.css","/roof/files-viewer350.css","/roof/workspace.css","/roof/workspace-commands.css","/roof/workspace-files.css","/roof/files-view.css","/roof/files-dialogs.css","/roof/workspace-activity.css","/roof/workspace-recovery.css","/organise/releases/4.38.2/store.js","/os.webmanifest"];
const OS_MODE = ["inflite.ai", "os.inflite.ai"].includes(self.location.hostname) || /^(?:localhost|127\.0\.0\.1|\[::1\])$|\.(?:localhost|test)$/.test(self.location.hostname) && new URL(self.location.href).searchParams.get("os") === "1";
if (OS_MODE) FILES.push(...OS_FILES);
const shellPrefix = "inflite-shell-set-";
async function reuseShellFiles(previous, next) {
  // Hash the stored bytes against the *new* worker. A stale or damaged response is fetched again.
  const missing = [], paths = FILES.values();
  async function copy() {
    for (const path of paths) {
      // Read the document again for the current release's security headers.
      if (path !== "/") {
        try {
          const response = await previous.match(path);
          if (response?.status === 200 && !response.redirected &&
              !/(?:^|,)\s*(?:no-store|private)\b/i.test(response.headers.get("Cache-Control") || "")) {
            const hash = await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
            if ("sha256-" + btoa(String.fromCharCode(...new Uint8Array(hash))) === INTEGRITY[path]) {
              await next.put(path, response);
              continue;
            }
          }
        } catch { /* An evicted or unreadable entry can still be fetched. */ }
      }
      missing.push(path);
    }
  }
  await Promise.all(Array.from({ length: 4 }, copy));
  return missing;
}
async function installShell() {
  const names = await caches.keys();
  const existing = names.includes(releaseCache);
  const cache = await caches.open(releaseCache);
  try {
    const previous = names.filter(name => name.startsWith(shellPrefix))
      .map(name => name.slice(shellPrefix.length))
      .filter(build => validBuild(build) && compareBuild(build, RELEASE) < 0)
      .sort((a, b) => compareBuild(b, a))[0];
    // Only stage individual copies in a new generation. A reinstall of the active
    // generation must replace all of its files in a single Cache Storage operation.
    const files = !existing && previous ? await reuseShellFiles(await caches.open(shellPrefix + previous), cache) : FILES;
    await cache.addAll(files.map(path => new Request(new URL(path, self.location.origin), {
      cache: "no-cache", mode: "same-origin", credentials: "omit", redirect: "error", integrity: INTEGRITY[path]
    })));
    const script = await cache.match("/app.js");
    if (!script || !(await script.text()).includes('const BUILD = "' + RELEASE + '";')) {
      throw Error("The shell release changed during installation.");
    }
  } catch (error) {
    if (!existing) await caches.delete(releaseCache);
    throw error;
  }
}
self.addEventListener("install", e => e.waitUntil(installShell()));
self.addEventListener("message", (e) => {
  if (e.data?.ifl === "activate-shell" && e.data.build === RELEASE && sameOrigin(e.source?.url)) {
    e.waitUntil((async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const alone = windows.every(client => client.id === e.source.id || client.frameType === "nested");
      e.ports[0]?.postMessage(alone ? { activating:true } : { activating:false, reason:"other-windows" });
      if (alone) await self.skipWaiting();
    })());
  } else if (e.data?.ifl === "renew") {
    e.ports[0]?.postMessage({ ifl: "renewed", ...(e.data.build ? { build: RELEASE } : {}) });
  }
  else if (e.data?.ifl === "badge" && !noteClients.has(e.source?.id)) e.waitUntil?.(refreshBadge());
  else if (typeof e.data?.ifl === "string" && e.data.ifl.startsWith("notes") && e.source && sameOrigin(e.source.url)) {
    e.waitUntil?.(runNotes(() => notesAsked(e.data, e.ports?.[0], e.source.id)));
  }
  else if (e.data?.ifl === "keep" && e.source && sameOrigin(e.source.url)) e.waitUntil?.(keep(e.data));
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("today-app-") && k !== SHELL) await caches.delete(k);
      for (const k of await caches.keys()) if (k.startsWith("inflite-shell-set-") && k !== releaseCache) await caches.delete(k);
      await runNotes(async () => {
        const log = await noteTx(s => s);
        await closeNotes(n => !sameNoteScope(log, n.data));
        await badge(null);
      });
      await self.clients.claim();
    })()
  )
);
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin || u.pathname.startsWith("/api/")) return;
  if (r.mode === "navigate") {
    // (Today's one page, at /; the same page at a module's /<app>/, from the network, else the copy of / (never kept as
    // /: what the hub sends there may be the app's milestone-1 page, with its switch off); any other address is the 404
    // page, or a page of the hub's, from the network)
    if (u.pathname === "/" || u.pathname === "/index.html") e.respondWith(keptFirst(e, "/"));
    else if (ROOF_DOCS.includes(u.pathname) && !engineAt(u)) e.respondWith(roofDoc(e));
    return;
  }
  // Public pages load their renderer and form from the network under an installed shell.
  if (r.referrer === self.location.origin + "/roof/bubbles.js?about") return;
  if (u.pathname === "/contact/form.js" && r.referrer?.startsWith(self.location.origin + "/contact/")) return;
  if (FILES.includes(u.pathname) && !u.search) e.respondWith(keptFirst(e, u.pathname));
  else if (moduleFile(u)) e.respondWith(fromModule(e, u));
});
async function shellAsset(key) {
  try { return await (await caches.open(releaseCache)).match(key); }
  catch { return null; }
}
async function keptFirst(e, key) {
  return await shellAsset(key) || fetch(e.request);
}

// ---- the modules (One roof, spec §8.2; s24 §8): each one's page at /<app>/, and its files kept when the page asks ----
const ROOF_DOCS = MOD_APPS.flatMap((a) => [`/${a}/`, `/${a}/index.html`]);
async function roofDoc(e) {
  const kept = () => shellAsset("/");
  let res;
  try {
    res = await fetch(e.request);
  } catch (err) {
    const k = await kept();
    if (k) return k;
    throw err;
  }
  // Keep an installed shell's HTML and scripts together even when a newer
  // release is on the network. Standalone module documents remain live.
  if (res.ok && res.headers.get("X-InFlite-Shell") === "1") return (await kept()) || res;
  return res.status >= 500 ? (await kept()) || res : res;
}
// The module's files, as the page names them ({ ifl: "keep", app, build, files }, modules.js keepOffline, once a build
// per page): for an app that is a module, a build as the apps number them, and at most 60 of that app's own files at plain
// paths (no query, no vendor/ nor a NET file, never its worker or version; files and lazy, C4; Chats' only its roof/* and its own
// <name>.js or .css, never in/, tracker* or handover*). Kept all or nothing, in roof-<app>-<build>: a build already
// kept whole is left as it is (nothing fetched: every open of the page asks again, offline too); otherwise each file is
// fetched afresh and answered whole by this site before any is put, so one that fails leaves every kept copy as it was
// (only a cache this ask made is let go, should putting fail); once it's whole, the app's older builds are let go. One
// ask at a time per app (an old tab's, for an older build, can't finish last and take the newer one's place), and never
// for a build older than one kept already.
const KEEP_APPS = MOD_APPS, KEEP_MAX = 60;
function usableModule(path, response) {
  if (!response || response.status !== 200 || response.redirected ||
      /(?:^|,)\s*no-store\b/i.test(response.headers.get("Cache-Control") || "")) return false;
  const type = (response.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  return path.endsWith(".css") ? type === "text/css" : /^(?:text|application)\/(?:javascript|ecmascript)$/.test(type);
}
// (the files that are only ever the network's, never kept nor preloaded: s24 §8's NET, as roofcontract has it. Weather's
// radar stack and rain files, Fitness's maps, social feed, 3D world, share card, file formats and reader; Chats' flight sheets, QR scan and
// their geodata and decoder, and crypto.js's Argon2; and anyone's vendor/, above)
const NET = { weather: /^\/weather\/(radar|radarmix|mapstyle|mapgl|mapleaf|rainmap|radarrain)\.js$/, fitness: /^\/fitness\/(map|astra-ride-core|astra-review|mapstyle|share|social|formats|fit|reader|alpine|alpine-desktop|alpine-course|alpine-land|alpine-scene|alpine-mesh|alpine-rider|alpine-light|alpine-post|alpine-scenery|alpine-wgsl|astra-club|astra-tv|astra-expeditions|astra-regulars|astra-planner|astra-return|astra-timing|astra-continent|astra-journeys|astra-peloton|astra-deck|astra-earth|astra-earth-data|astra-identity|astra-garage|astra-race-rules|astra-racing|astra-twin)\.js$/, chats: /^\/chats\/(roof\/flight|roof\/scan|moon|space|land|placegrid|places|countries|shapes|jsqr|argon2|argon2w)\.js$/ };
// Only static code/styles may enter a build cache. API aliases and documents
// must never become a retained response, even after a mistaken keep message.
const ORGANISE_ASSETS = new Set(["/organise/app.js", "/organise/store.js", "/organise/model.js", "/organise/editor.js", "/organise/links.js", "/organise/actions.js", "/organise/organise.css", "/organise/editor.css", "/organise/import.js", "/organise/connected.js"]);
const organiseAsset = (p) => ORGANISE_ASSETS.has(p) || /^\/organise\/releases\/\d+\.(?:\d{2}|\d+\.\d+)\/[\w.-]+$/.test(p) && ORGANISE_ASSETS.has('/organise/'+p.split('/').at(-1));
const ORGANISE_APPS = ["calendar","notes","people"];
const moduleAsset = (p) => /\.(?:js|css)$/.test(p) && !/\/api(?:\/|$)/i.test(p);
const keeping = new Map(), keepQueue = new Map();
const validBuild = value => typeof value === "string" && /^\d{1,8}\.(?:\d{2}|\d{1,8}\.\d{1,8})$/.test(value);
function keepList(d) {
  if (!d || !KEEP_APPS.includes(d.app) || !validBuild(d.build) || !Array.isArray(d.files) || !d.files.length || d.files.length > KEEP_MAX) return null;
  const base = `/${d.app}/`, out = new Set();
  for (const f of d.files) {
    if (typeof f !== "string" || (!f.startsWith(base) && !(ORGANISE_APPS.includes(d.app) && organiseAsset(f))) || !moduleAsset(f) || !/^\/[\w./-]+$/.test(f) || /\/vendor\//.test(f) || NET[d.app]?.test(f) || f === base + "sw.js" || f === base + "version" || f.endsWith("/")) return null;
    let u;
    try { u = new URL(f, self.location.origin); } catch { return null; }
    if (u.origin !== self.location.origin || u.pathname !== f) return null;
    if (d.app === "chats" && !chatsFile(f)) return null;
    out.add(f);
  }
  return [...out];
}
function keep(d) {
  const files = keepList(d);
  if (!files) return Promise.resolve(false);
  const name = `roof-${d.app}-${d.build}`;
  if (keeping.has(name)) return keeping.get(name);
  const job = (keepQueue.get(d.app) || Promise.resolve())
    .then(() => keepNow(d.app, d.build, files))
    .catch(() => false)
    .finally(() => { keeping.delete(name); if (keepQueue.get(d.app) === job) keepQueue.delete(d.app); });
  keeping.set(name, job);
  keepQueue.set(d.app, job);
  return job;
}
// Within the same major, the three-part release series follows the legacy series.
function compareBuild(a, b) {
  const left = a.split('.').map(Number), right = b.split('.').map(Number);
  return left[0] - right[0] || left.length - right.length || left[1] - right[1] || (left[2] || 0) - (right[2] || 0);
}
async function keepNow(app, build, files) {
  const prefix = `roof-${app}-`, name = prefix + build;
  const builds = (await caches.keys()).filter((k) => k.startsWith(prefix) && validBuild(k.slice(prefix.length)));
  // (a later build kept already: an old tab's ask, never kept over it)
  if (builds.some((k) => compareBuild(k.slice(prefix.length), build) > 0)) return false;
  const had = builds.includes(name);
  if (!(had && (await whole(name, files)))) {
    let got;
    try {
      got = await Promise.all(files.map(async (f) => {
        const res = await fetch(f, { cache: "no-cache", credentials: "omit", redirect: "error" });
        if (res.type !== "basic" || !usableModule(f, res)) throw new Error("not kept");
        return [f, res];
      }));
    } catch {
      return false;
    }
    try {
      const c = await caches.open(name);
      for (const [f, res] of got) await c.put(f, res);
    } catch {
      if (!had) await caches.delete(name).catch(() => {});
      return false;
    }
  }
  for (const k of builds) if (k !== name) await caches.delete(k).catch(() => {});
  return true;
}
// (every file asked for is in that cache)
async function whole(name, files) {
  try {
    const c = await caches.open(name);
    for (const f of files) if (!usableModule(f, await c.match(f))) return false;
    return true;
  } catch {
    return false;
  }
}
// (Chats' files that can be kept: its module's /chats/roof/*, and Chat's own files it imports, /chats/<name>.js or .css)
const chatsFile = (p) => /^\/chats\/(roof\/[\w./-]+|[\w.-]+\.(js|css))$/.test(p) && !/^\/chats\/(sw\.js$|in\/|tracker|handover)/.test(p) && !p.endsWith("/");
// (a file of a module's app at the hub, as the module loads it: from the network first, else the kept copy, where
// there's no answer or the hub's failing; a 404 (its switch off) is the hub's word and passed on. Chats' files are
// loaded stamped, ?v=<12 hex> (MAIN's stampImports), or plain; the kept copy is by path, whichever)
const modOf = (u) => MOD_APPS.find((a) => u.pathname.startsWith(`/${a}/`)) || null;
const moduleFile = (u) => {
  if (!moduleAsset(u.pathname)) return false;
  const a = modOf(u);
  if (a === "chats") return (!u.search || /^\?v=[0-9a-f]{12}$/.test(u.search)) && chatsFile(u.pathname);
  if(organiseAsset(u.pathname)&&!u.search)return true;
  return !!a && !u.search && u.pathname !== `/${a}/sw.js` && u.pathname !== `/${a}/version` && !u.pathname.endsWith("/");
};
// One build of an app's files for each page. A page whose ask had no answer (a phone waking, its network not up yet) and
// was given a kept copy is given that build's copies after too, wherever that build has them, so it never puts the
// network's newer files beside the kept ones (a new list.js calling into a kept logic.js that hasn't what it needs).
// A page running a kept build is told it's behind by the module's own version watch, as it is offline.
const pinned = new Map();
const pinOf = (e, prefixes) => (e.clientId ? e.clientId + " " + prefixes.join(" ") : null);
function pin(key, name) {
  if (!key) return;
  pinned.delete(key);
  pinned.set(key, name);
  for (const k of pinned.keys()) { if (pinned.size <= 200) break; pinned.delete(k); }
}
async function fromModule(e, u) {
  const prefixes = organiseAsset(u.pathname) ? ORGANISE_APPS.map(app => `roof-${app}-`) : [`roof-${modOf(u)}-`];
  const key = pinOf(e, prefixes);
  // (the newest kept build that has this file and is usable, or only the named one)
  const kept = async (only) => {
    try {
      const release = /\/releases\/(\d+\.(?:\d{2}|\d+\.\d+))\//.exec(u.pathname)?.[1];
      const candidates = [];
      for (const name of await caches.keys()) {
        if (only && name !== only) continue;
        const prefix = prefixes.find(p => name.startsWith(p));
        if (!prefix) continue;
        const build = name.slice(prefix.length);
        if (validBuild(build) && (!release || build === release)) candidates.push({ name, build });
      }
      candidates.sort((a, b) => compareBuild(b.build, a.build));
      for (const { name } of candidates) {
        const response = await (await caches.open(name)).match(u.pathname);
        if (usableModule(u.pathname, response)) return { name, response };
      }
    } catch {}
    return null;
  };
  const was = key && pinned.get(key);
  if (was) {
    const k = await kept(was);
    if (k) return k.response;
  }
  const fallback = async () => {
    const k = await kept();
    if (k) pin(key, k.name);
    return k?.response || null;
  };
  let res;
  try {
    res = await fetch(e.request);
  } catch (err) {
    const k = await fallback();
    if (k) return k;
    throw err;
  }
  return res.status >= 500 ? (await fallback()) || res : res;
}

// ---- notifications: every app's, here ----
// The encrypted push carries its recipient. Old or unverified deliveries get a generic notice so
// push services still see a visible notification. Only a verified session can keep or show details.
const APPS = ["chat", ...MOD_APPS, "today"];
const NAME = { chat: "Chat", today: "Today", ...Object.fromEntries(MOD_APPS.map((a) => [a, MODS[a].name])) };
// (an older payload, with no app: Chat's by its address, else Today's)
const appOf = (d) => (APPS.includes(d.app) ? d.app : typeof d.url === "string" && d.url.includes("/pigeon/") ? "chat" : "today");
self.addEventListener("push", (e) => {
  let d;
  try {
    d = (e.data ? e.data.json() : {}) || {};
  } catch {
    d = { body: e.data?.text() };
  }
  if (typeof d !== "object") d = {};
  e.waitUntil(notify(d));
});
async function notify(d) {
  const data = await runNotes(async () => {
    const log = await noteAccess({ establish: noteOwner(d.owner) && noteEpoch(d.epoch) });
    if (!sameNoteScope(log, d)) {
      await showNote("InFlite", "Open InFlite to check your notifications.", { tag: "ifl:notice" });
      return;
    }
    if (noteEvent(d.wake)) {
      const next = await noteTx((s,now) => notePrune(s,now));
      const wake = next?.list.find(n=>n.event===d.wake && !n.seen && !n.cleared && !noteLater(n) && n.until);
      if (wake) {
        const {id,app,url} = wake;
        await showNote(wake.title,wake.body,{ tag:wake.tag || "ifl-wake", data:{owner:log.owner,epoch:log.epoch,id,app,url,event:wake.event,expires:wake.expires} });
        await notesChanged(next);
      }
      return;
    }
    const app = appOf(d), url = openAt(app, d.url), tag = d.tag ? `${app}:${String(d.tag).slice(0, 120)}` : "";
    const title = typeof d.title === "string" && d.title ? d.title.slice(0, 200) : NAME[app];
    const body = typeof d.body === "string" ? d.body.slice(0, 600) : "";
    const { owner, epoch } = log;
    const event = noteEvent(d.event) ? d.event : null;
    const expires = Number.isSafeInteger(d.expires) ? d.expires : null;
    if (event && [...log.list,...log.gone].some(n=>n.event===event)) return;
    if (expires && expires <= Date.now()) return;
    const data = { owner, epoch, app, url, id: noteId(), ...(event && {event}), ...(expires && {expires}) };
    await showNote(title, body, { tag: tag || undefined, renotify: !!tag, data });
    const next = await noteTx((s, now) => noteAdd(s, { id: data.id, app, title, body, url, tag, at: now, event, expires }, now));
    await notesChanged(next);
    return data;
  });
  if (data?.app === "chat") await chatCame(data);
  if (data?.app === "mail") await mailWords(d, data);
}
function showNote(title, body, options) {
  const config = { body, icon:"/icon-192.png", badge:"/icon-192.png", ...options };
  const capacity = self.Notification?.maxActions || 0;
  if (capacity && options.data?.id) {
    const choices = [{action:"seen",title:"Mark read"}];
    if (!options.data.expires || options.data.expires > Date.now()+3600000)
      choices.unshift({action:"later",title:"Snooze 1 hour"});
    return self.registration.showNotification(title, { ...config, actions:choices.slice(0,capacity) })
      .catch(() => self.registration.showNotification(title,config).catch(()=>{}));
  }
  return self.registration.showNotification(title, config).catch(() => {});
}
// Mail authorizes the sender and subject separately. Discard the response if the original
// session or notification has changed while that request was pending.
const MAIL = () => { const o = new URL(self.location.origin), host = o.hostname === "os.inflite.ai" ? "inflite.ai" : o.host.replace(/^next\./, ""); return `${o.protocol}//email.${host}`; };
async function mailWords(d, data) {
  if (typeof d.tag !== "string" || !/^[\w-]{1,64}$/.test(d.tag)) return;
  const words = await fetch(`${MAIL()}/api/notice/${d.tag}`, { credentials: "include", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const ok = (x) => typeof x === "string" && x.length > 0 && x.length <= 120;
  if (!ok(words?.title) || !ok(words?.body)) return;
  await runNotes(async () => {
    const log = await noteAccess();
    if (!sameNoteScope(log, data) || !log.list.some(n => n.id === data.id)) return;
    const visible = await shownNotes();
    if (!visible.some(n => sameNoteScope(log, n.data) && n.data.id === data.id)) return;
    await showNote(words.title, words.body, { tag: `mail:${d.tag}`, renotify: false, silent: true, data });
    await notesChanged(await noteTx(s => ({ ...s, list: s.list.map(n => n.id === data.id ? { ...n, title: words.title, body: words.body } : n) })));
  });
}
// The icon counts only verified, unread entries from this session's log.
async function badge(s) {
  try {
    const n = s ? noteUnread(s) : 0;
    if (self.navigator?.setAppBadge) await (n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge?.());
  } catch {}
}

// ---- the log: every notification shown here, for Today's bell ----
// Kept in IndexedDB (inflite-notes → kv → "log": { owner, epoch, list, gone }): each one shown (id, app, title,
// body, url, tag, at, seen), newest first, at most 50 and 14 days. Opening a notice marks it read.
// Clearing it in the inbox or Notification Centre removes it. A new alert with the same tag replaces the old one.
// The inbox can restore a cleared alert for one minute. Every change runs in a single queued transaction.
const NOTE_MAX = 50, NOTE_AGE = 14 * 864e5, GONE_MAX = 100;
function noteId() { return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10); }
const noteOwner = id => typeof id === "string" && /^[\w-]{1,100}$/.test(id);
const noteEpoch = epoch => typeof epoch === "string" && /^[a-f\d]{64}$/.test(epoch);
const sameNoteScope = (a, b) => !!a && !!b && a.owner === b.owner && a.epoch === b.epoch;
function noteState(raw) {
  if (!noteOwner(raw?.owner) || !noteEpoch(raw?.epoch)) return null;
  const ok = (x) => x && typeof x === "object" && typeof x.id === "string" && Number.isFinite(x.at);
  return { owner: raw.owner, epoch: raw.epoch, list: Array.isArray(raw.list) ? raw.list.filter(ok) : [], gone: Array.isArray(raw.gone) ? raw.gone.filter(ok) : [] };
}
// All clients share the worker queue. Only delivery ids, expected revisions and
// dispositions go to the account. Unconfirmed changes survive a network failure.
const noteEvent = key => typeof key === "string" && /^[a-f0-9]{32}$/.test(key);
const noteLater = (n, now = Date.now()) => n.until > now;
const noteMode = n => n.cleared ? "clear" : n.seen ? "seen" : noteLater(n) ? "later" : "unread";
const noteEdit = (n, patch) => ({ ...n, ...patch, pending: !!(patch.event || n.event) });
async function noticeDevice() {
  try {
    const sub = await Promise.race([self.registration.pushManager.getSubscription(),
      new Promise(done=>setTimeout(()=>done(null),600))]);
    if (sub?.endpoint) {
      const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sub.endpoint)));
      return btoa(String.fromCharCode(...bytes.slice(0,12))).replaceAll("+","-").replaceAll("/","_");
    }
  } catch {}
  return null;
}
function applyNoteStates(s, states, now) {
  const incoming = new Map(states.map(v => [v.key, v]));
  const closed = new Set();
  function merge(n) {
    const value = incoming.get(n.event);
    if (!value || value.rev <= (n.rev || 0)) return n;
    const { mode, rev, until, changed } = value;
    if (mode === "clear" || mode === "resolved" || mode === "later" || mode === "seen") closed.add(n.id);
    return { ...n, rev, pending:false, seen:mode === "seen",
      cleared:mode === "clear" ? changed : mode === "resolved" ? 1 : null,
      until:mode === "later" ? until : null };
  }
  const list = s.list.map(merge);
  const gone = s.gone.map(n => {
    const value = incoming.get(n.event);
    return value && value.rev > (n.rev || 0) ? { ...n, rev:value.rev, pending:false } : n;
  });
  return { log:notePrune({ ...s, list, gone },now), closed };
}
async function syncNotes(s) {
  if (!s) return;
  const rows = [...s.list, ...s.gone.filter(n=>n.pending)].filter(n=>noteEvent(n.event));
  if (!rows.length) return;
  const changes = rows.filter(n=>n.pending).map(n=>({ key:n.event, rev:n.rev || 0, mode:noteMode(n), until:n.until || null }));
  const device = changes.some(c=>c.mode==="later") ? await noticeDevice() : null;
  try {
    const response = await fetch("/api/notification-state", { method:"POST", credentials:"same-origin", redirect:"error", cache:"no-store",
      signal:AbortSignal.timeout(2000), headers:{"Content-Type":"application/json","X-Inflite":"1"},
      body:JSON.stringify({ owner:s.owner, epoch:s.epoch, keys:rows.map(n=>n.event), changes, device }) });
    if (!response.ok) {
      if (response.status===401 || response.status===409) await noteAccess();
      return;
    }
    const data = await response.json();
    if (!sameNoteScope(s,data) || !Array.isArray(data.states) || !data.states.some(v=>rows.some(n=>n.event===v.key && v.rev>(n.rev||0)))) return;
    const {log,closed} = applyNoteStates(s,data.states,Date.now());
    const next = await noteTx(current => sameNoteScope(current,s) ? log : current);
    if (!sameNoteScope(next,s)) return;
    if (closed.size) await closeNotes(n=>sameNoteScope(s,n.data) && closed.has(n.data.id));
    const view = list => list.filter(n=>!n.cleared).map(n=>[n.id,n.seen,n.until||0]);
    if (JSON.stringify(view(s.list)) !== JSON.stringify(view(log.list))) await notesChanged(next);
  } catch { /* Retry the stored edits next time this sign-in opens its inbox. */ }
}
function notePrune(s, now) {
  const fresh = (x) => x.at > now - NOTE_AGE;
  return { ...s, list: s.list.filter(n => fresh(n) && (!n.expires || n.expires > now) && (!n.cleared || n.cleared > now - 60000)).sort((a, b) => b.at - a.at).slice(0, NOTE_MAX), gone: s.gone.filter(fresh).slice(-GONE_MAX) };
}
// (one shown: first, in the place of any with its id or tag, and no longer gone)
function noteAdd(s, n, now) {
  const same = (x) => x.id === n.id || (n.tag && x.tag === n.tag);
  return notePrune({ ...s, list: [{ ...n, seen: !!n.seen }, ...s.list.filter((x) => !same(x))], gone: s.gone.filter((g) => !same(g)) }, now);
}
// (those with these ids, or these tags, out of it, and kept as gone)
function noteDrop(s, ids = [], tags = [], now = Date.now()) {
  const hit = (x) => ids.includes(x.id) || (!!x.tag && tags.includes(x.tag));
  const out = s.list.filter(hit).map((x) => ({ id: x.id, tag: x.tag || "", at: now, ...(x.event && {event:x.event,rev:x.rev,cleared:now,pending:true}), until:x.until,expires:x.expires }));
  for (const id of ids) if (!out.some((g) => g.id === id)) out.push({ id, tag: "", at: now });
  return notePrune({ ...s, list: s.list.filter((x) => !hit(x)), gone: [...s.gone.filter((g) => !out.some((o) => o.id === g.id)), ...out] }, now);
}
// (cleared ones put back, the bell's Undo: only those the log let go of in the last minute;
// never over one that's since come with its tag)
function noteBack(s, back, now) {
  const ok = back.filter((n) => s.gone.some((g) => g.id === n.id && g.at > now - 60e3) && !s.list.some((x) => x.id === n.id || (n.tag && x.tag === n.tag)));
  if (!ok.length) return s;
  const ids = ok.map((n) => n.id);
  return notePrune({ ...s, list: [...s.list, ...ok.map(n => {
    const g=s.gone.find(x=>x.id===n.id);
    return noteEdit(n,{event:g.event,rev:g.rev,until:g.until,expires:g.expires});
  })], gone: s.gone.filter((g) => !ids.includes(g.id)) }, now);
}
function noteUnread(s) { return s.list.filter(x => !x.seen && !x.cleared && !noteLater(x)).length; }
function noteSeen(s, ids) {
  return { ...s, list:s.list.map(n=>n.seen || n.cleared || (ids ? !ids.has(n.id) : noteLater(n)) ? n : noteEdit(n,{seen:true,until:null})) };
}
// (those showing in Notification Centre that the log hasn't, nor has had: added, unseen)
function noteMerge(s, shown, now) {
  for (const n of shown) {
    if (!sameNoteScope(s, n.data) || typeof n.data.id !== "string" || !n.data.id) continue;
    const { id, url, event, expires } = n.data;
    if (expires && expires <= now) continue;
    if (s.list.some(x => x.id === id) || s.gone.some(g => g.id === id)) continue;
    const app = appOf(n.data);
    const at = Number.isFinite(n.timestamp) && n.timestamp > 0 && n.timestamp <= now ? n.timestamp : now;
    s = noteAdd(s, { id, app, title: String(n.title || NAME[app]).slice(0, 200), body: String(n.body || "").slice(0, 600), url: openAt(app, url), tag: n.tag || "", at, event, expires }, now);
  }
  return notePrune(s, now);
}
// Serialize authentication, notification changes and replies. Mail's lookup runs outside this
// queue so it cannot delay a sign-out or account replacement.
let noteQ = Promise.resolve(), noteDbP = null, noteUnavailable = false, badgeJob = null, bellChecks = 0;
const noteClients = new Map();
function runNotes(work) {
  const job = noteQ.then(work).catch(() => null);
  noteQ = job.then(() => {}, () => {});
  return job;
}
function refreshBadge() {
  const checks = bellChecks;
  return badgeJob ||= new Promise(resolve => setTimeout(resolve, 150)).then(() => {
    if (checks === bellChecks) return runNotes(async () => badge(await noteAccess()));
  }).finally(() => { badgeJob = null; });
}
function noteDb() {
  return (noteDbP ||= new Promise((ok) => {
    let settled = false;
    const t = setTimeout(() => done(null), 2000);
    function done(db) {
      if (settled) { db?.close(); return; }
      settled = true;
      clearTimeout(t);
      if (db) db.onversionchange = () => { db.close(); noteDbP = null; };
      ok(db);
    }
    try {
      const r = indexedDB.open("inflite-notes", 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore("kv"); } catch { done(null); } };
      r.onsuccess = () => done(r.result || null);
      r.onerror = () => done(null);
    } catch { done(null); }
  }).then(db => {
    if (!db) noteDbP = null;
    return db;
  }));
}
async function noteTx(fn) {
  const db = await noteDb();
  if (!db) return null;
  return new Promise((ok) => {
    let out = null, end = false, tx;
    const t = setTimeout(() => { try { tx?.abort(); } catch {} fin(null); }, 2000);
    function fin(v) { if (end) return; end = true; clearTimeout(t); ok(v); }
    try {
      tx = db.transaction("kv", "readwrite");
      const st = tx.objectStore("kv"), q = st.get("log");
      q.onsuccess = () => {
        try {
          out = fn(noteState(q.result), Date.now());
          if (out) st.put(out, "log"); else st.delete("log");
        } catch { try { tx.abort(); } catch {} fin(null); }
      };
      tx.oncomplete = () => fin(out);
      tx.onerror = tx.onabort = () => fin(null);
    } catch { fin(null); }
  });
}
const shownNotes = () => self.registration.getNotifications().catch(() => []);
async function closeNotes(test) {
  for (const n of await shownNotes()) if (test(n)) try { n.close(); } catch {}
}
async function noteSession() {
  try {
    const r = await fetch("/api/notification-session", { credentials: "same-origin", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000) });
    if (r.status === 401) return null;
    if (!r.ok) return;
    const s = await r.json();
    if (s?.signedIn === false) return null;
    if (s?.signedIn === true && noteOwner(s.owner) && noteEpoch(s.epoch)) return { owner: s.owner, epoch: s.epoch };
  } catch {}
}
async function noteAccess({ establish = false } = {}) {
  const log = await noteTx(s => s);
  if (!log && !establish) {
    await closeNotes(n => n.tag !== "ifl:notice");
    await badge(null);
    return null;
  }
  const scope = await noteSession();
  if (scope === undefined) {
    noteClients.clear();
    await closeNotes(n => n.tag !== "ifl:notice");
    if (!noteUnavailable) {
      noteUnavailable = true;
      await notesChanged(null, true);
    }
    return null;
  }
  noteUnavailable = false;
  if (sameNoteScope(log, scope)) return log;
  const next = await noteTx(() => establish && scope ? { ...scope, list: [], gone: [] } : null);
  noteClients.clear();
  await closeNotes(n => !sameNoteScope(next, n.data));
  if (log) await notesChanged(next, true);
  return next;
}
const notesSaid = (s) => ({ ifl: "notes", owner: s?.owner, epoch: s?.epoch,
  unavailable: !s && noteUnavailable, revisit: s?.list.some(n=>n.cleared) || s?.gone.some(n=>n.pending), list: s?.list.filter(n=>!n.cleared) || [], unread: s ? noteUnread(s) : 0, kept: !!s });
// Broadcast only an invalidation. Each bell must prove its own scope before the worker replies.
async function notesChanged(s, reset = false, except = null) {
  await badge(s);
  const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true }).catch(() => []);
  const live = new Set(wins.map(w => w.id));
  for (const id of noteClients.keys()) if (!live.has(id)) noteClients.delete(id);
  for (const w of wins) if (w.id !== except && sameOrigin(w.url)) try { w.postMessage({ ifl: reset ? "notes-reset" : "notes-updated" }); } catch {}
}
// A page's ask ({ ifl: "notes" } the list; "notes-seen" marks selected ids, or all for older pages; "notes-clear" { ids }
// or { all } cleared, their notifications closed in Notification Centre too; "notes-back" { list } those just cleared put
// back, their notifications left closed), answered on its port with the list
async function notesAsked(d, port, client) {
  if (d.ifl === "notes-forget") {
    const log = await noteTx(s => s);
    let stale = sameNoteScope(log, d);
    if (!stale && (!log || log.owner === d.owner || !d.owner)) {
      const session = await noteSession();
      stale = session === null || (!!session && !!log && !sameNoteScope(log, session));
    }
    if (stale) {
      await noteTx(() => null);
      noteClients.clear();
      await closeNotes(() => true);
      await notesChanged(null, true);
    }
    port?.postMessage({ ifl: "notes-forgotten" });
    return;
  }
  if (port && d.ifl === "notes" && noteOwner(d.owner)) bellChecks++;
  const log = port && noteOwner(d.owner) && await noteAccess();
  if (!log || log.owner !== d.owner || (d.ifl !== "notes" && log.epoch !== d.epoch)) {
    noteClients.delete(client);
    port?.postMessage(notesSaid(null));
    return;
  }
  let s, fresh;
  const shown = await shownNotes();
  for (const n of shown) {
    if (sameNoteScope(log,n.data) && n.data.expires && n.data.expires<=Date.now()) try { n.close(); } catch {}
  }
  const notesNow = (fn = s => s) => noteTx((s, now) => sameNoteScope(log,s) ? fn(noteMerge(s, shown, now), now) : s);
  // After resuming a suspended tab, check for an Undo on another device
  // before discarding the last local copy of a remotely cleared alert.
  const missedUndo = d.ifl==="notes" && log.list.some(n=>n.cleared && n.cleared<=Date.now()-60000);
  if (missedUndo) await syncNotes(log);
  if (d.ifl === "notes-defer" || d.ifl === "notes-unread") {
    const ids = new Set(Array.isArray(d.ids) ? d.ids.slice(0,NOTE_MAX) : []);
    const until = d.ifl === "notes-defer" ? d.until : null;
    s = await notesNow((st,now) => {
      if (d.ifl === "notes-defer" && (!Number.isSafeInteger(until) || until<=now || until>now+7*864e5 ||
          st.list.some(n=>ids.has(n.id) && until>=Math.min(n.expires || Infinity,n.at+NOTE_AGE)))) return st;
      return { ...st, list:st.list.map(n=>ids.has(n.id) && !n.cleared ? noteEdit(n,{seen:false,until}) : n) };
    });
    if (s && until) await closeNotes(n=>sameNoteScope(log,n.data) && s.list.some(x=>x.id===n.data.id && x.until===until));
  } else if (d.ifl === "notes-seen") {
    const ids = d.ids === undefined ? null : new Set(Array.isArray(d.ids) ? d.ids.filter(id => typeof id === "string").slice(0, NOTE_MAX) : []);
    s = await notesNow(st => {
      fresh = st.list.filter(x => !x.seen && (!ids || ids.has(x.id))).map(x => x.id);
      return noteSeen(st, ids);
    });
  }
  else if (d.ifl === "notes-back") {
    const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
    const back = (Array.isArray(d.list) ? d.list : []).slice(0, NOTE_MAX).filter((x) => x && typeof x.id === "string" && Number.isFinite(x.at))
      .map((x) => ({ id: x.id.slice(0, 120), app: APPS.includes(x.app) ? x.app : "today", title: str(x.title, 200), body: str(x.body, 600),
        url: typeof x.url === "string" && x.url.startsWith("/") && !x.url.startsWith("//") ? x.url.slice(0, 2000) : "/", tag: str(x.tag, 130), at: x.at, seen: x.seen !== false }));
    s = await notesNow((st, now) => noteBack(st, back, now));
  } else if (d.ifl === "notes-clear") {
    const ids = Array.isArray(d.ids) ? d.ids.filter((x) => typeof x === "string").slice(0, NOTE_MAX * 2) : [];
    let dropped = [];
    s = await notesNow((st, now) => {
      dropped = d.all === true ? st.list : st.list.filter((x) => ids.includes(x.id));
      return d.all === true ? noteDrop(st, st.list.map((x) => x.id), [], now) : noteDrop(st, ids, [], now);
    });
    const ours = new Set(dropped.map(n => n.id));
    await closeNotes(n => sameNoteScope(log, n.data) && ours.has(n.data.id));
  } else if (d.ifl === "notes") s = await notesNow();
  else return;
  if (!sameNoteScope(s,log)) { port?.postMessage(notesSaid(null)); return; }
  if (client && s) noteClients.set(client, { owner: s.owner, epoch: s.epoch });
  try { port?.postMessage(fresh ? { ...notesSaid(s), fresh } : notesSaid(s)); } catch {}
  if (d.ifl === "notes") await badge(s);
  else await notesChanged(s, false, client);
  if (!missedUndo) await syncNotes(s);
}
// (Chat's: every window of this site's told, those no worker of this one's controls included (Chats has its own), then
// one pulse; anything going wrong is let be: an open Chat's own pulse does the same)
async function chatCame(scope) {
  const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true }).catch(() => []);
  for (const w of wins) if (sameOrigin(w.url)) w.postMessage({ inflight: "sync" });
  const token = await tokenHere();
  if (token?.me?.id === scope.owner && sameNoteScope(await runNotes(() => noteAccess()), scope)) await fetch("/api/pigeon/pulse", { method: "POST", credentials: "same-origin", headers: { Authorization: "Bearer " + token.token, "Content-Type": "application/json" }, body: JSON.stringify({ since: Date.now() }) }).catch(() => {});
}
// the sign-in Chat keeps on this phone (pigeon/sw.js's own), or null when signed out
const tokenHere = () => new Promise((res) => {
  try {
    const r = indexedDB.open("inflight", 1);
    r.onupgradeneeded = () => { r.transaction.abort(); res(null); };   // (nothing kept here yet: not signed in)
    r.onerror = () => res(null);
    r.onsuccess = () => { try { const db = r.result, q = db.transaction("kv").objectStore("kv").get("session"); db.close(); q.onsuccess = () => res(q.result?.token ? q.result : null); q.onerror = () => res(null); } catch (_) { res(null); } };
  } catch (_) { res(null); }
});
const sameOrigin = (u) => { try { return new URL(u).origin === self.location.origin; } catch { return false; } };

// Where a notification opens, by its app: the app in full, at what it's about (§11.4). Its own address's path, made the
// hub's (Chat's /pigeon/#open=<id> → /chats/#open=<id>; Weather's ./?lat=… → /weather/?lat=…; Fitness's ./ →
// /fitness/#today; Markets' ./#s=TSCO → /markets/#s=TSCO, ./ → /markets/#today; Today's / → /), never another site's
const BASES = { chat: "/chats/", today: "/", ...Object.fromEntries(MOD_APPS.map((a) => [a, `/${a}/`])) };
const HOSTS = { chat: "chat", ...Object.fromEntries(MOD_APPS.map((a) => [a, MODS[a].host])) };
function openAt(app, raw) {
  const base = BASES[app] || "/", at = new URL(base, self.location.origin);
  let u;
  try { u = new URL(typeof raw === "string" && raw ? raw : base, app === "chat" || app === "today" ? self.location.origin : at); } catch { u = at; }
  // (an app's own address: its path, here)
  if (u.origin !== self.location.origin) {
    const sub = /^([a-z]+)\./.exec(u.hostname)?.[1];
    if (!/^https?:$/.test(u.protocol) || !HOSTS[app] || sub !== HOSTS[app]) return wanted(app, at);
    u = new URL(base + u.pathname.replace(/^\/(pigeon\/)?/, "") + u.search + u.hash, self.location.origin);
  }
  let path = u.pathname;
  if (app === "chat") path = path.replace(/^\/pigeon(\/|$)/, "/chats/");
  // (a path that isn't the app's: the app, at its start)
  if (app === "today" ? path !== "/" && path !== "/index.html" : !path.startsWith(base)) return wanted(app, at);
  return wanted(app, new URL(path + u.search + u.hash, self.location.origin));
}
// (Fitness and Markets opened on a section: Today, where it says none)
function wanted(app, u) {
  if ((app === "fitness" || app === "markets") && !u.hash) u.hash = "#today";
  return u.pathname + u.search + u.hash;
}

self.addEventListener("notificationclick", e => {
  const n = e.notification;
  n.close();
  e.waitUntil(runNotes(async () => {
    if (n.tag === "ifl:notice") return openIn("/");
    const log = await noteAccess();
    if (!sameNoteScope(log, n.data)) return;
    const s = await noteTx((s, now) => {
      const merged=noteMerge(s,[n],now);
      const until=now+3600000;
      if (e.action==="later") return { ...merged, list:merged.list.map(x=>
        x.id===n.data.id && !x.cleared && until<Math.min(x.at+NOTE_AGE,x.expires||Infinity)
          ? noteEdit(x,{seen:false,until}) : x) };
      return noteSeen(merged,new Set([n.data.id]));
    });
    await notesChanged(s);
    if (e.action!=="later" && e.action!=="seen") await openIn(openAt(appOf(n.data), n.data.url), log);
    await syncNotes(s);
  }));
});
self.addEventListener("notificationclose", e => e.waitUntil(runNotes(async () => {
  const log = await noteAccess();
  const d = e.notification.data;
  if (!sameNoteScope(log, d) || typeof d.id !== "string") return;
  if (!log.list.some(n=>n.id===d.id && !n.cleared && !noteLater(n))) return;
  const s = await noteTx((s, now) => noteDrop(s, [d.id], [], now));
  await notesChanged(s);
  await syncNotes(s);
})));
const HEARD = 1000;
async function openIn(path, scope) {
  const wins = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }).catch(() => []))
    .filter(w => sameOrigin(w.url) && w.frameType !== "nested" && (!scope || sameNoteScope(scope, noteClients.get(w.id))));
  const win = wins.find((w) => w.focused) || wins.find((w) => w.visibilityState === "visible") || wins[0];
  if (win) {
    try { await win.focus(); } catch {}
    // (a window of the framework (Today's page, at / or a module's /<app>/): told to route there in the page, One roof's
    // {ifl:"route"}; any other page of this site's: told to open it, as before. A window at /<app>/ that doesn't say
    // it's routed is the app's milestone-1 page there (its switch off, or its old worker not yet retired), which hears
    // only an open, and isn't this worker's to send elsewhere: told to open it, as milestone 1 did, before any other way.
    // So a module's page is told to route first only where the hub says that module is on (routes); dark, it's told to
    // open at once, with no second's wait, and to route only if it doesn't say it's heard)
    const at = frameAt(win.url), route = await routes(at);
    if (await told(win, path, route ? "route" : "open", scope)) return;
    if (ROOF_DOCS.includes(at) && (await told(win, path, route ? "open" : "route", scope))) return;
  }
  // (an app's page, where the hub can't serve it just now (before its key, or rolled back): Today, which sends it to the
  // app's own address, as it did before the hub)
  const url = new URL(path === "/" || path.startsWith("/#") || (await hubReady()) ? path : `/#go=${encodeURIComponent(path)}`, self.location.origin).href;
  if (win?.navigate) { try { if (await win.navigate(url)) return; } catch {} }
  await self.clients.openWindow(url);
}
const FRAMEWORK = ["/", "/index.html", ...ROOF_DOCS];
// (a window's path, as the framework's: never an engine's)
const frameAt = (u) => { try { const x = new URL(u); return engineAt(x) ? "" : x.pathname; } catch { return ""; } };
// (the window told where: true once it says it's heard ({ifl:"opened"}, or {ifl:"routed"} for a route), within a second)
function told(win, url, kind = "open", scope) {
  const heard = kind === "route" ? "routed" : "opened";
  const data = { ifl: kind, url, ...(scope ? { owner: scope.owner, epoch: scope.epoch } : {}) };
  return new Promise((ok) => {
    let ch = null;
    try { ch = new MessageChannel(); } catch {}
    if (!ch) { win.postMessage(data); return ok(true); }
    const done = (v) => { clearTimeout(t); try { ch.port1.close(); } catch {} ok(v); };
    const t = setTimeout(() => done(false), HEARD);
    ch.port1.onmessage = (e) => { if (e.data?.ifl === heard) done(true); };
    try { win.postMessage(data, [ch.port2]); } catch { done(false); }
  });
}
// (whether the hub's Worker can serve the apps' pages: its own word, GET /api/hub, as Today's page asks it (404 or 503:
// no); no word in two seconds, or none at all (no network), taken as yes, so the page itself is tried)
async function hubReady() {
  const w = await askHub();
  if (!w) return true;
  return typeof w.j?.ready === "boolean" ? w.j.ready : w.status !== 404 && w.status !== 503;
}
// (the hub's word, { status, j }, or null for none in two seconds; the modules it says are on (apps) kept while this
// worker runs, for routes)
let hubApps = null;
async function askHub() {
  try {
    const r = await fetch("/api/hub", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(2000) });
    const j = r.ok ? await r.json() : null;
    if (j?.apps && typeof j.apps === "object") hubApps = j.apps;
    return { status: r.status, j };
  } catch {
    return null;
  }
}
// (whether a window at that path is the framework's, to be told to route: Today's page always; /weather/ as stage 1 did,
// unless the hub's last word had Weather off (never asked for it); another module's page only when the hub, asked now
// (its last word, where it gives none), says that module is on)
async function routes(at) {
  if (!ROOF_DOCS.includes(at)) return FRAMEWORK.includes(at);
  const app = at.split("/")[1];
  if (app === "weather") return hubApps?.weather !== false;
  await askHub();
  return hubApps?.[app] === true;
}

// The browser renewed this phone's subscription: the new one put in the old one's place, in every app's table that had
// it, so notifications carry on without InFlite being opened first (the account's device route; an older account side,
// Today's own as before)
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil(
    (async () => {
      const post = (path, body) =>
        fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-Inflite": "1" }, body: JSON.stringify(body) });
      let sub = e.newSubscription;
      if (!sub) {
        const { key } = await (await fetch("/api/push/key", { credentials: "same-origin" })).json();
        const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((key.length + 3) % 4));
        sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
      }
      const was = e.oldSubscription?.endpoint;
      const body = { sub: sub.toJSON(), ...(was && was !== sub.endpoint ? { was } : {}) };
      const r = await post("/api/device", body).catch(() => null);
      if (r?.ok) return;
      if (r && r.status !== 404 && r.status !== 501) return;
      // (an account side from before the device route: Today's own move, else the new one added)
      if (body.was) {
        const moved = await post("/api/push/move", body).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        if (moved?.moved) return;
      }
      await post("/api/push", { sub: sub.toJSON() });
    })().catch(() => {})
  );
});
