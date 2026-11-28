// Tela do monitor multiparamétrico: ECG (verde), pletismografia (ciano) e
// respiração (amarelo) com varredura da esquerda para a direita.
// Os valores fisiológicos vêm do script (que futuramente lerá o motor
// fisiológico). Forma de onda ilustrativa — NÃO é um modelo clínico validado.
shader_type spatial;
render_mode unshaded, cull_back, shadows_disabled;

uniform float sim_time = 0.0;
uniform float heart_rate = 78.0;
uniform float resp_rate = 16.0;
uniform int rhythm = 0;          // 0 sinusal, 1 FV, 2 assistolia, 3 TV
uniform float powered = 1.0;
uniform float trace_width = 0.42; // fração da tela usada pelos traçados
uniform float window_sec = 4.0;
uniform float alarm = 0.0;

float gauss(float x, float m, float s) { return exp(-pow((x - m) / s, 2.0)); }

float ecg(float t) {
	if (rhythm == 2) { return sin(t * 7.0) * 0.01; }
	if (rhythm == 1) {
		return 0.35 * sin(t * 31.0) + 0.25 * sin(t * 23.0 + 1.3) + 0.15 * sin(t * 41.0 + 0.4);
	}
	float period = 60.0 / max(heart_rate, 1.0);
	float p = fract(t / period);
	if (rhythm == 3) {
		return 0.8 * sin(p * 6.2831) * (1.0 - 0.3 * gauss(p, 0.75, 0.1));
	}
	return 0.12 * gauss(p, 0.15, 0.025) - 0.12 * gauss(p, 0.265, 0.009) + 1.0 * gauss(p, 0.30, 0.011)
		- 0.28 * gauss(p, 0.335, 0.011) + 0.28 * gauss(p, 0.56, 0.05);
}

float pleth(float t) {
	if (rhythm == 1 || rhythm == 2) { return 0.0; }
	float period = 60.0 / max(heart_rate, 1.0);
	float p = fract((t - 0.18) / period);
	return 0.9 * gauss(p, 0.25, 0.09) + 0.35 * gauss(p, 0.52, 0.08) - 0.4;
}

float resp(float t) {
	float period = 60.0 / max(resp_rate, 1.0);
	return 0.5 * sin(fract(t / period) * 6.2831);
}

float sample_time(float x) {
	float c = fract(sim_time / window_sec);
	float d = c - x;
	if (d < 0.0) { d += 1.0; }
	return sim_time - d * window_sec;
}

// Desenha um traço com espessura em pixels (aproximada por derivada).
float trace(float x, float y, float center, float amp, int kind) {
	float dx = 1.0 / 320.0;
	float v0; float v1; float v2;
	float t0 = sample_time(x - dx); float t1 = sample_time(x); float t2 = sample_time(x + dx);
	if (kind == 0) { v0 = ecg(t0); v1 = ecg(t1); v2 = ecg(t2); }
	else if (kind == 1) { v0 = pleth(t0); v1 = pleth(t1); v2 = pleth(t2); }
	else { v0 = resp(t0); v1 = resp(t1); v2 = resp(t2); }
	float lo = center + amp * min(v0, min(v1, v2));
	float hi = center + amp * max(v0, max(v1, v2));
	float th = 0.006;
	float inside = step(lo - th, y) * step(y, hi + th);
	return inside;
}

void fragment() {
	vec2 uv = vec2(UV.x, 1.0 - UV.y);
	vec3 bg = vec3(0.01, 0.02, 0.025);
	vec3 col = bg;
	if (powered > 0.5) {
		// grade discreta
		vec2 g = fract(uv * vec2(24.0, 12.0));
		float grid = step(0.96, g.x) + step(0.95, g.y);
		col += vec3(0.0, 0.04, 0.03) * min(grid, 1.0);
		float x = uv.x / trace_width;
		if (x <= 1.0) {
			float c = fract(sim_time / window_sec);
			float gap = step(0.0, x - c) * step(x - c, 0.03);
			if (gap < 0.5) {
				col = mix(col, vec3(0.15, 1.0, 0.35), trace(x, uv.y, 0.72, 0.18, 0));
				col = mix(col, vec3(0.2, 0.85, 1.0), trace(x, uv.y, 0.43, 0.10, 1));
				col = mix(col, vec3(1.0, 0.9, 0.2), trace(x, uv.y, 0.15, 0.08, 2));
			}
		}
		// faixa superior de status (vermelha quando em alarme)
		if (uv.y > 0.93) {
			col = mix(vec3(0.05, 0.12, 0.2), vec3(0.8, 0.05, 0.05), alarm * step(0.5, fract(sim_time * 1.5)));
		}
	}
	ALBEDO = col;
	EMISSION = col * 1.4;
}
