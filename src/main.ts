import { mount } from 'svelte';
import App from './App.svelte'
import favicon from './favicon.svg?inline'

// Set from here because the kiln serves the page of ESPHome, not our index.html
const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]') ?? document.createElement('link');
icon.rel = 'icon';
icon.href = favicon;
document.head.append(icon);

const app = mount(App, {
  target: document.getElementsByTagName('esp-app').item(0),
});

export default app
