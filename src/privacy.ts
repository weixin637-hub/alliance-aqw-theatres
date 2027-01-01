import './fonts.ts';
import './style.css';
import { CONTACT } from './config';
if (CONTACT) document.getElementById('contact')!.textContent = `${CONTACT}.`;
