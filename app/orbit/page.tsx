import type {Metadata} from 'next';
import Orbit from './orbit';
import './orbit.css';

export const metadata:Metadata={title:'K9 Orbit | k9digital.shop',alternates:{canonical:'/orbit'}};
export default function OrbitPage(){return <Orbit/>;}
