// Mgła zależna od wysokości (poziom grafiki 3). W dolinach i tuż nad ziemią powietrze jest
// gęstsze, a wierzchołki wzgórz wystają ponad mgiełkę, jak rano nad Wartą.
// Podmieniamy wspólne fragmenty shaderów three.js, więc mgła działa we wszystkich materiałach.
// Włącza ją ujemna gęstość mgły sceny: sam znak jest przełącznikiem, liczy się wartość bezwzględna.
import * as THREE from 'three';

export const POZIOM_MGLY = 3;

THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
	varying float vFogDepth;
	varying float vFogNadKamera;
#endif
`;
// Wysokość punktu względem kamery: druga oś świata odczytana z macierzy widoku.
THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vFogNadKamera = dot( vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ), mvPosition.xyz );
#endif
`;
THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace(
  'varying float vFogDepth;',
  'varying float vFogDepth;\n\tvarying float vFogNadKamera;',
);
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float gestoscMgly = abs( fogDensity );
		if ( fogDensity < 0.0 ) {
			// Poniżej kamery mgła gęstnieje, wysoko ponad nią rzednie.
			gestoscMgly *= 0.62 + 0.95 * exp( - max( vFogNadKamera + 4.0, 0.0 ) / 22.0 );
		}
		float fogFactor = 1.0 - exp( - gestoscMgly * gestoscMgly * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`;
