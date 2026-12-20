import './style.css';
import { mountSandbox } from './editor/app';

mountSandbox(document.querySelector<HTMLDivElement>('#app')!);
