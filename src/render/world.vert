#ifdef GROUND
in vec4 signal;
in float tag;
out vec4 work;
flat out int candidate;
#else
in vec3 color;
out vec3 tint;
out vec2 coords;
#endif
out vec3 wp;
out vec3 wn;
out float axial;
void main(){
 #ifdef GROUND
 wp=position;
 wn=normal;
 work=signal;
 candidate=int(tag+.5);
 #else
 wp=(instanceMatrix*vec4(position,1.)).xyz;
 mat3 m=mat3(instanceMatrix);
 wn=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
 tint=color*instanceColor;
 coords=uv;
 #endif
 vec4 eye=viewMatrix*vec4(wp,1.);
 axial=-eye.z;
 gl_Position=projectionMatrix*eye;
}
