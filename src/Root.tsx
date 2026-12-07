import React from 'react';
import {Composition} from 'remotion';
import {Commercial} from './Commercial';
export const Root: React.FC = () => (
  <>
    <Composition id="Comercial" component={Commercial} durationInFrames={1800} fps={30} width={1920} height={1080} defaultProps={{vertical:false}}/>
    <Composition id="ComercialVertical" component={Commercial} durationInFrames={1800} fps={30} width={1080} height={1920} defaultProps={{vertical:true}}/>
  </>
);
