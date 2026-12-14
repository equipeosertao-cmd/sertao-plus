import React from 'react';
import {Composition} from 'remotion';
import {Commercial} from './Commercial';
import {Convite, TOTAL, totalDe} from './Convite';
export const Root: React.FC = () => (
  <>
    <Composition id="Comercial" component={Commercial} durationInFrames={1920} fps={30} width={1920} height={1080} defaultProps={{vertical:false}}/>
    <Composition id="ComercialVertical" component={Commercial} durationInFrames={1920} fps={30} width={1080} height={1920} defaultProps={{vertical:true}}/>
    <Composition id="Convite" component={Convite} durationInFrames={Math.round(TOTAL*30)} fps={30} width={1920} height={1080} defaultProps={{vertical:false}}/>
    <Composition id="ConviteVertical" component={Convite} durationInFrames={Math.round(TOTAL*30)} fps={30} width={1080} height={1920} defaultProps={{vertical:true}}/>
    <Composition id="ConviteN" component={Convite} durationInFrames={Math.round(totalDe('n')*30)} fps={30} width={1920} height={1080} defaultProps={{vertical:false, voz:'n'}}/>
    <Composition id="ConviteNVertical" component={Convite} durationInFrames={Math.round(totalDe('n')*30)} fps={30} width={1080} height={1920} defaultProps={{vertical:true, voz:'n'}}/>
    <Composition id="ConviteF" component={Convite} durationInFrames={Math.round(totalDe('f')*30)} fps={30} width={1920} height={1080} defaultProps={{vertical:false, voz:'f'}}/>
    <Composition id="ConviteFVertical" component={Convite} durationInFrames={Math.round(totalDe('f')*30)} fps={30} width={1080} height={1920} defaultProps={{vertical:true, voz:'f'}}/>
  </>
);
