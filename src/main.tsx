import { render } from 'preact';
import { App } from './ui/app';
import { starte } from './ui/store';
import './stil/grund.css';
import './stil/rahmen.css';
import './stil/stundenplan.css';
import './stil/seiten.css';
import './stil/druck.css';

starte().then(() => render(<App />, document.getElementById('app')!));
