import type {Metadata} from 'next';
import Booster from './booster';
import './booster.css';
export const metadata:Metadata={
 title:'K9 Booster | k9digital.shop',
 description:'Explore social media promotion packages and see transparent prices in Myanmar kyats.',
 alternates:{canonical:'/booster'},
};
export default function BoosterPage(){return <Booster/>;}
