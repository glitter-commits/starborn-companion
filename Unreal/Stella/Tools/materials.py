"""Run via UE PythonScript. Only creates missing assets, never edits existing materials."""
import unreal as u

ROOT='/Game/Characters/Stella/Materials'
E=u.EditorAssetLibrary
L=u.MaterialEditingLibrary
P=u.MaterialProperty
T=u.AssetToolsHelpers.get_asset_tools()
WHITE=u.load_asset('/Engine/EngineResources/WhiteSquareTexture')
if not WHITE:
    raise RuntimeError("Default texture unavailable")
E.make_directory(ROOT)
def new(name,cls,factory):
    if E.does_asset_exist(ROOT+'/'+name): return None
    obj=T.create_asset(name,ROOT,cls,factory())
    if obj is None: raise RuntimeError(name)
    return obj
def save(obj):
    if not E.save_loaded_asset(obj,False): raise RuntimeError(obj.get_name())
def prop(obj,**values):
    for k,v in values.items(): obj.set_editor_property(k,v)
    return obj
def node(cls,x,y,**kwargs):
    return prop(L.create_material_expression(mat,getattr(u,'MaterialExpression'+cls),x,y),**kwargs)
def link(a,b,pin,output=''):
    if not L.connect_material_expressions(a,output,b,pin): raise RuntimeError(pin)
def out(n,p,output=''):
    if not L.connect_material_property(n,output,p): raise RuntimeError(str(p))
def vector(name,y):
    return node('VectorParameter',-1250,y,parameter_name=name,default_value=u.LinearColor(1,1,1,1))
def scalar(name,y,value):
    return node('ScalarParameter',-1250,y,parameter_name=name,default_value=value)
def tex(name,y):
    return node('TextureSampleParameter2D',-1250,y,parameter_name=name,texture=WHITE)
def mul(a,b,x,y):
    n=node('Multiply',x,y)
    link(a,n,'A')
    link(b,n,'B')
    return n
def finish():
    L.set_material_usage(mat,u.MaterialUsage.MATUSAGE_SKELETAL_MESH)
    L.layout_material_expressions(mat)
    L.recompile_material(mat)
    save(mat)
profile=new('SSP_Stella',u.SubsurfaceProfile,u.SubsurfaceProfileFactory)
if profile: save(profile)
else: profile=E.load_asset(ROOT+'/SSP_Stella')
mat=new('M_Stella_Master',u.Material,u.MaterialFactoryNew)
if mat:
    prop(mat,shading_model=u.MaterialShadingModel.MSM_SUBSURFACE_PROFILE,subsurface_profile=profile)
    # Identical world-space sampling on both sides. Never derive the mask from local object bounds.
    detail=node('Custom',-480,0)
    inputs={'P':node('WorldPosition',-1150,-380),'N':node('PixelNormalWS',-1150,-180),
            'MicroTex':node('TextureObjectParameter',-1150,120,parameter_name='MicroDetail',texture=WHITE),
            'Scale':scalar('TilesPerCm',520,.65),'Strength':scalar('DetailStrength',650,.045)}
    code="""float3 w=pow(abs(normalize(N)),4.0);
w/=max(dot(w,float3(1,1,1)),0.0001);
float3 q=P*Scale;
float f=Texture2DSample(MicroTex,MicroTexSampler,q.yz).r*w.x
       +Texture2DSample(MicroTex,MicroTexSampler,q.xz).r*w.y
       +Texture2DSample(MicroTex,MicroTexSampler,q.xy).r*w.z;
return lerp(1.0,f,saturate(Strength));"""
    prop(detail,inputs=[prop(u.CustomInput(),input_name=k) for k in inputs],code=code,
         output_type=u.CustomMaterialOutputType.CMOT_FLOAT1)
    for k,v in inputs.items(): link(v,detail,k)
    base=mul(tex('SkinAlbedo',-700),vector('SkinTint',-900),-600,-640)
    out(mul(base,detail,-180,-330),P.MP_BASE_COLOR)
    out(scalar('SkinRoughness',810,.48),P.MP_ROUGHNESS)
    out(scalar('ProfileWeight',940,1.),P.MP_OPACITY)
    finish()
for suffix,param in [('Robe','PrimaryRobeColour'),('Trim','SecondaryTrimColour'),('Glow','AccentGlowColour'),('Hair','HairTint'),('Eyes','EyeTint')]:
    mat=new('M_Stella_'+suffix,u.Material,u.MaterialFactoryNew)
    if not mat: continue
    tinted=mul(tex('Albedo',0),vector(param,-260),-800,0)
    if suffix=='Robe':
        blend=node('LinearInterpolate',-440,0)
        link(tinted,blend,'A')
        link(mul(tinted,tex('PatternTexture',430),-780,460),blend,'B')
        link(scalar('UsePattern',760,0.),blend,'Alpha')
        tinted=blend
    if suffix=='Trim': out(scalar('MetallicTrimStrength',500,.5),P.MP_METALLIC)
    if suffix=='Glow': out(mul(tinted,scalar('GlowStrength',500,1.3),-500,600),P.MP_EMISSIVE_COLOR)
    out(tinted,P.MP_BASE_COLOR)
    finish()
