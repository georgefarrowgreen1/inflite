// Parts that one screen needed first. A screen's are two files here, <name>.tsx and <name>.css, and one line below: the
// styles are gathered by themselves (tools/styles.mjs). Look in base.tsx and patterns.tsx first, and keep to the tokens:
// tools/lint-design.mjs reads these files too. The second group is here ahead of what goes in it, so that this file stays as it is
// while each is filled. Every part is shown in every state in ../../gallery/, in a file of the same name.
export * from './parts.tsx';
export * from './day.tsx'; export * from './today.tsx'; export * from './lakeside.tsx';
export * from './b1.tsx'; export * from './reach.tsx'; export * from './icon-pick.tsx';
export * from './weather.tsx'; export * from './weather-map.tsx';
export * from './chat.tsx';
export * from './library.tsx';
export * from './mail.tsx'; export * from './pen.tsx';
export * from './fitness.tsx';
export * from './ask.tsx'; export * from './whole.tsx';

export * from './chart.tsx'; export * from './view.tsx';
export * from './week.tsx'; export * from './find.tsx';
export * from './talk.tsx';
export * from './money.tsx';
export * from './map.tsx'; export * from './routes.tsx';
export * from './training.tsx'; export * from './ride.tsx';
export * from './status.tsx'; export * from './store.tsx'; export * from './options.tsx';
export * from './drawn.tsx';
export * from './invest.tsx'; export * from './worth.tsx';
export * from './season.tsx'; export { heightsOf, hillsOf, type Height, type Push } from './land.ts';
export * from './coming.tsx';
export * from './covered.tsx';
