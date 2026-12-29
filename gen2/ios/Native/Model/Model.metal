// Made by tools/model.mjs from Astra's own shader: don't change it here. Run `npm run model`.
// source: 84f7ec0185fd9702
#include <metal_stdlib>
#include <simd/simd.h>

using metal::uint;

// Which of the three it draws: 0 the shadow, 1 the bike, 2 the rider.
constant int modelActor [[function_constant(0)]];
constant int modelInstanced [[function_constant(1)]];

namespace model_vertex {
struct _mslBufferSizes {
    uint size1;
};

struct type_1 {
    metal::float4 inner[66];
};
struct Scene {
    type_1 tyrePlane;
    metal::float2 guidePanel;
    char _pad2[8];
    metal::float4 guideAngles;
    metal::float3 eye;
    metal::float3 forward;
    metal::float3 right;
    metal::float3 up;
    metal::float3 light;
    metal::float2 downwind;
    char _pad9[8];
    metal::float4 weather;
    float time;
    float transport;
    float season;
    float spraySpeed;
    metal::packed_float3 breath;
    int castShadow;
    metal::float2 lens;
    metal::float2 windTravel;
    metal::float4 ranges;
    metal::float3 sky;
    metal::float3 horizon;
    metal::float3 fill;
    metal::float3 beam;
    metal::float3 glow;
    metal::float3 anchor;
    metal::float3x3 sunView;
    int shadows;
    float twilight;
    float front;
    float detailLevel;
    float shelter;
    float seaAir;
    float snowRise;
    char _pad33[4];
    metal::float3 roadFilm;
    metal::float3 boreAxis;
    metal::packed_float3 vent;
    float tube;
    metal::float2 lavaLight;
    char _pad38[8];
    metal::float4 bore;
    metal::float2 cloudTravel;
    char _pad40[8];
    metal::float4 stormBank;
    metal::float4 headlamp;
    int hdr;
    char _pad43[12];
};
struct type_8 {
    metal::float4x4 inner[15];
};
struct type_9 {
    metal::float4 inner[8];
};
struct type_10 {
    metal::float4 inner[3];
};
struct Actor {
    type_8 bones;
    type_9 chain;
    type_10 cogs;
    metal::float3x3 basis;
    metal::float4 cockpit;
    metal::float4 bikeSet;
    metal::float4 trim;
    metal::packed_float3 origin;
    float opacity;
    metal::packed_float3 roadNormal;
    float shade;
    metal::packed_float3 fit;
    float kitIndex;
    metal::packed_float3 drive;
    float shifting;
    metal::packed_float3 accessory;
    int bib;
    metal::float3 flutter;
    metal::float3 hairColor;
    metal::float3 shades;
    metal::float3 jersey;
    metal::float3 complexion;
    metal::float3 helmet;
    metal::float3 shoe;
    metal::float3 paint;
    metal::float2 brakes;
    metal::float2 groom;
    metal::float2 equipment;
    metal::float2 finish;
    metal::float2 freehub;
    metal::float2 spin;
    metal::float2 steer;
    metal::float2 chassis;
};
struct Draw {
    int actor;
    float opacity;
    uint record;
    uint instanced;
};
typedef Actor type_12[1];
struct VertexOutput {
    metal::float3 point;
    metal::float3 N;
    metal::float3 tint;
    metal::float3 localPos;
    metal::float2 uv;
    int kind;
    char _pad6[4];
    metal::float4 gl_Position;
    uint actorVarying;
    char _pad8[12];
};

uint actorSlot(
    constant Draw& draw,
    thread uint& actorVarying
) {
    uint _e2 = draw.record;
    uint _e4 = actorVarying;
    uint _e7 = uint(modelInstanced);
    return (_e7 != 0u) ? _e4 : _e2;
}

float gust(
    metal::float2 pos,
    constant Scene& global
) {
    metal::float2 pos_1_ = {};
    metal::float2 q = {};
    pos_1_ = pos;
    metal::float2 _e164_ = pos_1_;
    metal::float2 _e165_ = global.windTravel;
    q = (_e164_ - _e165_) / metal::float2(64.0);
    metal::float2 _e172_ = q;
    metal::float2 _e180_ = q;
    return (0.61 * metal::sin(metal::dot(_e172_, metal::float2(17.0, 8.0)))) + (0.39 * metal::sin(metal::dot(_e180_, metal::float2(-9.0, 29.0))));
}

int naga_f2i32(float value) {
    return static_cast<int>(metal::clamp(value, -2147483600.0, 2147483500.0));
}

int naga_mod(int lhs, int rhs) {
    int divisor = metal::select(rhs, 1, (lhs == (-2147483647 - 1) & rhs == -1) | (rhs == 0));
    return lhs - (lhs / divisor) * divisor;
}

int naga_div(int lhs, int rhs) {
    return lhs / metal::select(rhs, 1, (lhs == (-2147483647 - 1) & rhs == -1) | (rhs == 0));
}

void body(
    constant Draw& draw,
    device type_12 const& actors,
    thread uint& actorVarying,
    constant Scene& global,
    thread metal::float3& p_1_,
    thread metal::float3& n_1_,
    thread metal::float3& rgb_1_,
    thread metal::float3& st_1_,
    thread metal::float3& point,
    thread metal::float3& N,
    thread metal::float3& tint,
    thread metal::float3& localPos,
    thread metal::float2& uv,
    thread int& kind,
    thread uint& gl_InstanceIndex_1_,
    thread uint& gl_VertexIndex_1_,
    thread metal::float4& gl_Position,
    constant _mslBufferSizes& _buffer_sizes
) {
    int j = {};
    int corner = {};
    metal::float4 foot = {};
    metal::float4 axis = {};
    metal::float4 plane = {};
    metal::float3 side = {};
    float local_1 = {};
    float local_1_ = {};
    float h = {};
    metal::float3 lamp = {};
    metal::float3 ray = {};
    float rise = {};
    metal::float3 line = {};
    float seen = {};
    float age = {};
    float elapsed = {};
    float exhale = {};
    metal::float3 mouth = {};
    metal::float3 puff = {};
    float age_1_ = {};
    float rise_1_ = {};
    metal::float3 spray = {};
    metal::float3 pos_2_ = {};
    int joint = {};
    float local_2_ = {};
    float local_3_ = {};
    float jaw = {};
    bool leg = {};
    bool upper = {};
    float local_4_ = {};
    float side_1_ = {};
    float local_5_ = {};
    float power = {};
    float local_6_ = {};
    float recruitment = {};
    float strain = {};
    float local_7_ = {};
    float local_8_ = {};
    float release = {};
    float reach = {};
    float cover = {};
    float local_9_ = {};
    float slack = {};
    float ripple = {};
    float cloth = {};
    float fold = {};
    float wrinkle = {};
    metal::float4x4 b = {};
    metal::float3x3 orientation = {};
    metal::float3 squares = {};
    bool arm = {};
    int local_10_ = {};
    metal::float3 pivot = {};
    metal::float3 q_1_ = {};
    float t = {};
    metal::float3 cap = {};
    int local_11_ = {};
    int local_12_ = {};
    int lower = {};
    metal::float3 q_2_ = {};
    float dist = {};
    metal::float3 a = {};
    metal::float3 b_1_ = {};
    metal::float3 u = {};
    metal::float3 v = {};
    metal::float3 bend = {};
    float local_13_ = {};
    float local_14_ = {};
    float blend = {};
    metal::float3 hip = {};
    metal::float3 seat = {};
    metal::float3 seatNormal = {};
    float local_15_ = {};
    float blend_1_ = {};
    float local_16_ = {};
    float local_17_ = {};
    float local_18_ = {};
    float occluded = {};
    metal::float3 pit = {};
    float underarm = {};
    int part = {};
    int local_19_ = {};
    int local_20_ = {};
    metal::float2x2 crank = {};
    metal::float2 section = {};
    metal::float2 axle = {};
    float radius = {};
    float local_21_ = {};
    float local_22_ = {};
    float local_23_ = {};
    float inner = {};
    float local_24_ = {};
    float local_25_ = {};
    float sink = {};
    float mid = {};
    float tall = {};
    metal::float3 local_26_ = {};
    metal::float2x2 rolling = {};
    float local_27_ = {};
    metal::float2x2 steering = {};
    int k = {};
    metal::float2x2 cassette = {};
    int k_1_ = {};
    metal::float4 arc = {};
    float angle = {};
    metal::float2 normal = {};
    float run = {};
    metal::float2 axis_1_ = {};
    metal::float2 rot = {};
    metal::float2x2 swing = {};
    float weight = {};
    float angle_1_ = {};
    metal::float2x2 squeeze = {};
    metal::float3 local_28_ = {};
    metal::float3 local_29_ = {};
    float local_30_ = {};
    metal::float2x2 steering_1_ = {};
    metal::float3 local_31_ = {};
    metal::float3 local_32_ = {};
    float local_33_ = {};
    float local_34_ = {};
    float local_35_ = {};
    float local_36_ = {};
    float profile = {};
    float head = {};
    float deck = {};
    float stack = {};
    float local_37_ = {};
    metal::float2 radial = {};
    float radius_1_ = {};
    float arch = {};
    float flex = {};
    float local_38_ = {};
    metal::float3 ray_1_ = {};
    float ripple_1_ = {};
    float pressure = {};
    float fade = {};
    float push = {};
    float bend_1_ = {};
    metal::float3 along = {};
    metal::float3 side_2_ = {};
    float t_1_ = {};
    float slack_1_ = {};
    float angle_2_ = {};
    float pitch = {};
    metal::float3 radial_1_ = {};
    float wave = {};
    float ripple_2_ = {};
    float spinAngle = {};
    metal::float2 blade = {};
    float local_39_ = {};
    float alert = {};
    float phase = {};
    float walk = {};
    float gait = {};
    float stroke = {};
    float local_40_ = {};
    float journey = {};
    float a_1_ = {};
    float seed = {};
    float swell = {};
    float local_41_ = {};
    float a_2_ = {};
    metal::float2x2 turn = {};
    metal::float2 local_42_ = {};
    metal::float2 center = {};
    metal::float2 local_43_ = {};
    float roll = {};
    float t_2_ = {};
    float w = {};
    float angle_3_ = {};
    metal::float2 side_3_ = {};
    float lift = {};
    float local_44_ = {};
    float lift_1_ = {};
    float flap = {};
    metal::float2 away = {};
    float a_3_ = {};
    metal::float2x2 orbit = {};
    metal::float2 local_45_ = {};
    float age_2_ = {};
    float a_4_ = {};
    float size = {};
    float drift = {};
    float heat = {};
    float a_5_ = {};
    float arc_1_ = {};
    float radius_2_ = {};
    bool here = {};
    int pick = {};
    float local_46_ = {};
    float local_47_ = {};
    float a_6_ = {};
    metal::float3 d = {};
    float z = {};
    bool local_2 = {};
    bool local_3 = {};
    bool local_4 = {};
    bool local_5 = {};
    bool local_6 = {};
    bool local_7 = {};
    bool local_8 = {};
    bool local_9 = {};
    bool local_10 = {};
    bool local_11 = {};
    bool local_12 = {};
    bool local_13 = {};
    bool local_14 = {};
    bool local_15 = {};
    bool local_16 = {};
    bool local_17 = {};
    bool local_18 = {};
    bool local_19 = {};
    bool local_20 = {};
    bool local_21 = {};
    bool local_22 = {};
    bool local_23 = {};
    bool local_24 = {};
    bool local_25 = {};
    bool local_26 = {};
    bool local_27 = {};
    bool local_28 = {};
    bool local_29 = {};
    bool local_30 = {};
    bool local_31 = {};
    bool local_32 = {};
    bool local_33 = {};
    bool local_34 = {};
    bool local_35 = {};
    bool local_36 = {};
    bool local_37 = {};
    bool local_38 = {};
    bool local_39 = {};
    bool local_40 = {};
    bool local_41 = {};
    bool local_42 = {};
    bool local_43 = {};
    bool local_44 = {};
    bool local_45 = {};
    bool local_46 = {};
    bool local_47 = {};
    bool local_48 = {};
    bool local_49 = {};
    bool local_50 = {};
    bool local_51 = {};
    bool local_52 = {};
    bool local_53 = {};
    bool local_54 = {};
    bool local_55 = {};
    bool local_56 = {};
    bool local_57 = {};
    bool local_58 = {};
    bool local_59 = {};
    bool local_60 = {};
    bool local_61 = {};
    bool local_62 = {};
    bool local_63 = {};
    bool local_64 = {};
    bool local_65 = {};
    bool local_66 = {};
    bool local_67 = {};
    bool local_68 = {};
    bool local_69 = {};
    bool local_70 = {};
    bool local_71 = {};
    bool local_72 = {};
    bool local_73 = {};
    bool local_74 = {};
    bool local_75 = {};
    bool local_76 = {};
    bool local_77 = {};
    bool local_78 = {};
    bool local_79 = {};
    bool local_80 = {};
    bool local_81 = {};
    bool local_82 = {};
    bool local_83 = {};
    bool local_84 = {};
    bool local_85 = {};
    bool local_86 = {};
    bool local_87 = {};
    bool local_88 = {};
    bool local_89 = {};
    bool local_90 = {};
    bool local_91 = {};
    bool local_92 = {};
    bool local_93 = {};
    bool local_94 = {};
    bool local_95 = {};
    metal::float3 _e162_ = rgb_1_;
    tint = _e162_;
    metal::float3 _e163_ = n_1_;
    N = _e163_;
    metal::float3 _e164_1 = st_1_;
    kind = naga_f2i32(_e164_1.z + 0.5);
    metal::float3 _e169_ = st_1_;
    uv = _e169_.xy;
    metal::float3 _e171_ = p_1_;
    point = _e171_;
    metal::float3 _e172_1 = p_1_;
    localPos = _e172_1;
    int _e173_ = int(modelActor);
    if (_e173_ == 6) {
        {
            uint _e178_ = gl_InstanceIndex_1_;
            j = as_type<int>(as_type<uint>(3) * as_type<uint>(static_cast<int>(_e178_)));
            uint _e183_ = gl_VertexIndex_1_;
            corner = naga_mod(static_cast<int>(_e183_), 6);
            int _e188_ = j;
            metal::float4 _e190_ = global.tyrePlane.inner[_e188_];
            foot = _e190_;
            int _e192_ = j;
            metal::float4 _e196_ = global.tyrePlane.inner[as_type<int>(as_type<uint>(_e192_) + as_type<uint>(1))];
            axis = _e196_;
            int _e198_ = j;
            metal::float4 _e202_ = global.tyrePlane.inner[as_type<int>(as_type<uint>(_e198_) + as_type<uint>(2))];
            plane = _e202_;
            metal::float4 _e204_ = axis;
            metal::float4 _e206_ = plane;
            side = metal::cross(_e204_.xyz, _e206_.xyz);
            int _e210_ = corner;
            int _e213_ = corner;
            int _e217_ = corner;
            if (!((_e210_ == 1))) {
                local_2 = _e213_ == 2;
            } else {
                local_2 = true;
            }
            bool _e268 = local_2;
            if (!(_e268)) {
                local_3 = _e217_ == 4;
            } else {
                local_3 = true;
            }
            bool _e275 = local_3;
            if (_e275) {
                local_1 = 1.0;
            } else {
                local_1 = -1.0;
            }
            float _e225_ = local_1;
            int _e226_ = corner;
            int _e229_ = corner;
            int _e233_ = corner;
            if (!((_e226_ == 0))) {
                local_4 = _e229_ == 1;
            } else {
                local_4 = true;
            }
            bool _e290 = local_4;
            if (!(_e290)) {
                local_5 = _e233_ == 3;
            } else {
                local_5 = true;
            }
            bool _e297 = local_5;
            if (_e297) {
                local_1_ = -1.0;
            } else {
                local_1_ = 1.0;
            }
            float _e241_ = local_1_;
            uv = metal::float2(_e225_, _e241_);
            metal::float4 _e244_ = foot;
            tint.x = _e244_.w;
            uint _e246_ = gl_VertexIndex_1_;
            if (static_cast<int>(_e246_) < 6) {
                {
                    kind = 60;
                    metal::float2 _e251_ = uv;
                    uv = _e251_ * metal::float2(0.54, 1.22);
                    metal::float4 _e256_ = foot;
                    metal::float3 _e258_ = side;
                    metal::float2 _e259_ = uv;
                    metal::float4 _e263_ = axis;
                    metal::float2 _e265_ = uv;
                    point = (_e256_.xyz + (_e258_ * _e259_.x)) + (_e263_.xyz * _e265_.y);
                }
            } else {
                {
                    kind = 61;
                    metal::float4 _e273_ = plane;
                    metal::float4 _e275_ = plane;
                    h = 0.874 * metal::sqrt(metal::max(0.0, 1.0 - (_e273_.w * _e275_.w)));
                    metal::float4 _e283_ = foot;
                    metal::float4 _e285_ = axis;
                    metal::float3 _e290_ = side;
                    metal::float4 _e292_ = plane;
                    metal::float4 _e297_ = plane;
                    float _e299_ = h;
                    lamp = ((_e283_.xyz - (_e285_.xyz * 0.233)) + (_e290_ * (0.874 * _e292_.w))) - (_e297_.xyz * _e299_);
                    metal::float3 _e303_ = global.eye;
                    metal::float3 _e304_ = lamp;
                    ray = _e303_ - _e304_;
                    metal::float3 _e307_ = ray;
                    metal::float4 _e308_ = plane;
                    rise = metal::dot(_e307_, _e308_.xyz);
                    metal::float3 _e312_ = ray;
                    metal::float4 _e313_ = plane;
                    float _e315_ = rise;
                    line = _e312_ - (_e313_.xyz * _e315_);
                    metal::float3 _e319_ = line;
                    metal::float3 _e321_ = line;
                    metal::float3 _e322_ = line;
                    line = _e319_ * metal::rsqrt(metal::max(0.0001, metal::dot(_e321_, _e322_)));
                    metal::float4 _e327_ = axis;
                    metal::float4 _e330_ = axis;
                    metal::float3 _e332_ = line;
                    seen = _e327_.w * metal::max(0.0, -(metal::dot(_e330_.xyz, _e332_)));
                    float _e338_ = seen;
                    float _e341_ = rise;
                    float _e342_ = h;
                    if (!((_e338_ < 0.01))) {
                        local_6 = _e341_ <= _e342_;
                    } else {
                        local_6 = true;
                    }
                    bool _e413 = local_6;
                    if (_e413) {
                        {
                            gl_Position = metal::float4(0.0, 0.0, 2.0, 1.0);
                            return;
                        }
                    }
                    metal::float3 _e351_ = lamp;
                    metal::float3 _e352_ = ray;
                    float _e353_ = h;
                    float _e354_ = rise;
                    metal::float3 _e358_ = line;
                    metal::float2 _e359_ = uv;
                    metal::float3 _e365_ = line;
                    metal::float4 _e366_ = plane;
                    metal::float2 _e369_ = uv;
                    point = ((_e351_ + (_e352_ * (_e353_ / _e354_))) + ((_e358_ * _e359_.y) * 0.97)) + ((metal::cross(_e365_, _e366_.xyz) * _e369_.x) * 0.16);
                    metal::float3 _e376_ = tint;
                    float _e378_ = seen;
                    tint.x = _e376_.x * _e378_;
                }
            }
        }
    } else {
        int _e380_ = int(modelActor);
        if (_e380_ == 5) {
            {
                float _e383_ = global.time;
                metal::float3 _e386_ = n_1_;
                metal::float3 _e391_ = n_1_;
                age = metal::fract((_e383_ * (2.18 + (0.32 * _e386_.y))) + _e391_.x);
                float _e396_ = age;
                metal::float3 _e399_ = n_1_;
                elapsed = _e396_ / (2.18 + (0.32 * _e399_.y));
                metal::float3 _e408_ = global.breath;
                float _e410_ = elapsed;
                metal::float3 _e413_ = global.breath;
                exhale = metal::smoothstep(-0.12, 0.73, -(metal::cos(_e408_.x - (_e410_ * (1.61 + (3.82 * _e413_.y))))));
                uint _e505 = actorSlot(draw, actorVarying);
                metal::float4x4 _e425_ = actors[_e505].bones.inner[1];
                metal::float3 _e427_ = n_1_;
                mouth = (_e425_ * metal::float4(0.024 * (_e427_.z - 0.5), -0.051, 0.118, 1.0)).xyz;
                uint _e524 = actorSlot(draw, actorVarying);
                metal::float4 _e444_ = actors[_e524].bones.inner[1][2];
                float _e446_ = elapsed;
                metal::float3 _e450_ = global.breath;
                puff = (_e444_.xyz * _e446_) * (0.41 + (0.44 * _e450_.y));
                metal::float3 _e457_ = puff;
                metal::float3 _e459_ = n_1_;
                float _e463_ = age;
                puff.x = _e457_.x + (((_e459_.z - 0.5) * _e463_) * 0.41);
                metal::float3 _e469_ = puff;
                float _e471_ = elapsed;
                metal::float3 _e474_ = n_1_;
                puff.y = _e469_.y + (_e471_ * (0.5 + (0.36 * _e474_.y)));
                metal::float3 _e481_ = puff;
                float _e483_ = elapsed;
                float _e484_ = age;
                metal::float3 _e486_ = global.breath;
                puff.z = _e481_.z - (((_e483_ * _e484_) * _e486_.z) * 0.33);
                metal::float3 _e492_ = st_1_;
                uv = _e492_.xy * 2.17;
                uint _e589 = actorSlot(draw, actorVarying);
                metal::float3 _e496_ = actors[_e589].origin;
                uint _e594 = actorSlot(draw, actorVarying);
                metal::float3x3 _e497_ = actors[_e594].basis;
                metal::float3 _e498_ = mouth;
                metal::float3 _e499_ = puff;
                metal::float3 _e503_ = global.right;
                metal::float2 _e504_ = uv;
                metal::float3 _e507_ = global.up;
                metal::float2 _e508_ = uv;
                float _e514_ = age;
                point = (_e496_ + (_e497_ * (_e498_ + _e499_))) + (((_e503_ * _e504_.x) + (_e507_ * _e508_.y)) * (0.038 + (0.15 * _e514_)));
                metal::float3 _e519_ = point;
                metal::float3 _e521_ = point;
                metal::float2 _e523_ = global.downwind;
                metal::float4 _e524_ = global.weather;
                float _e527_ = elapsed;
                float _e529_ = age;
                metal::float2 _e533_ = _e521_.xz + ((((_e523_ * _e524_.w) * _e527_) * _e529_) * 1.13);
                point.x = _e533_.x;
                point.z = _e533_.y;
                float _e539_ = exhale;
                float _e541_ = age;
                metal::float3 _e546_ = global.breath;
                tint.x = (_e539_ * (1.0 - _e541_)) * (0.58 + (0.42 * _e546_.y));
                kind = 52;
            }
        } else {
            int _e552_ = int(modelActor);
            if (_e552_ == 4) {
                {
                    float _e555_ = global.time;
                    metal::float3 _e557_ = n_1_;
                    metal::float3 _e561_ = n_1_;
                    uint _e683 = actorSlot(draw, actorVarying);
                    metal::float3 _e564_ = actors[_e683].origin;
                    age_1_ = metal::fract(((_e555_ * (2.1 + _e557_.z)) + _e561_.x) + (_e564_.x * 0.0002));
                    float _e572_ = age_1_;
                    float _e575_ = age_1_;
                    metal::float3 _e580_ = n_1_;
                    float _e585_ = global.spraySpeed;
                    rise_1_ = (((4.0 * _e572_) * (1.0 - _e575_)) * (0.13 + (0.58 * _e580_.z))) * _e585_;
                    metal::float3 _e588_ = n_1_;
                    float _e592_ = age_1_;
                    float _e596_ = rise_1_;
                    metal::float3 _e597_ = p_1_;
                    float _e601_ = age_1_;
                    float _e604_ = global.spraySpeed;
                    spray = metal::float3(((_e588_.y - 0.5) * _e592_) * 0.67, _e596_, (_e597_.z - 0.15) - (_e601_ * (0.31 + (1.32 * _e604_))));
                    uint _e744 = actorSlot(draw, actorVarying);
                    metal::float3 _e611_ = actors[_e744].origin;
                    uint _e749 = actorSlot(draw, actorVarying);
                    metal::float3x3 _e612_ = actors[_e749].basis;
                    metal::float3 _e613_ = spray;
                    metal::float3 _e616_ = global.right;
                    metal::float2 _e617_ = uv;
                    metal::float3 _e620_ = global.up;
                    metal::float2 _e621_ = uv;
                    float _e627_ = age_1_;
                    point = (_e611_ + (_e612_ * _e613_)) + (((_e616_ * _e617_.x) + (_e620_ * _e621_.y)) * (0.014 + (0.018 * _e627_)));
                    metal::float3 _e632_ = point;
                    metal::float3 _e634_ = point;
                    metal::float2 _e636_ = global.downwind;
                    metal::float4 _e637_ = global.weather;
                    float _e640_ = age_1_;
                    float _e642_ = age_1_;
                    metal::float2 _e646_ = _e634_.xz + ((((_e636_ * _e637_.w) * _e640_) * _e642_) * 0.32);
                    point.x = _e646_.x;
                    point.z = _e646_.y;
                    float _e653_ = age_1_;
                    float _e655_ = global.spraySpeed;
                    tint.x = (1.0 - _e653_) * _e655_;
                }
            } else {
                int _e657_ = int(modelActor);
                if (_e657_ > 0) {
                    {
                        metal::float3 _e660_ = p_1_;
                        pos_2_ = _e660_;
                        uv = metal::float2(0.0);
                        int _e664_ = int(modelActor);
                        if (_e664_ == 2) {
                            {
                                metal::float3 _e667_ = st_1_;
                                joint = naga_f2i32(_e667_.x + 0.5);
                                metal::float3 _e673_ = rgb_1_;
                                uint _e838 = actorSlot(draw, actorVarying);
                                int _e678_ = actors[_e838].bib;
                                metal::float3 _e682_ = rgb_1_;
                                uint _e845 = actorSlot(draw, actorVarying);
                                metal::float3 _e687_ = actors[_e845].fit;
                                int _e693_ = joint;
                                metal::float3 _e696_ = st_1_;
                                metal::float3 _e701_ = st_1_;
                                uint _e855 = actorSlot(draw, actorVarying);
                                metal::float2 _e703_ = actors[_e855].groom;
                                if (_e673_.x == -2.0) {
                                    local_7 = _e678_ == 0;
                                } else {
                                    local_7 = false;
                                }
                                bool _e867 = local_7;
                                if (!(_e867)) {
                                    if (_e682_.x == -3.0) {
                                        local_9 = _e687_.z == 0.0;
                                    } else {
                                        local_9 = false;
                                    }
                                    bool _e880 = local_9;
                                    local_8 = _e880;
                                } else {
                                    local_8 = true;
                                }
                                bool _e882 = local_8;
                                if (!(_e882)) {
                                    if (_e693_ == 1) {
                                        local_11 = _e696_.y > 0.0;
                                    } else {
                                        local_11 = false;
                                    }
                                    bool _e894 = local_11;
                                    if (_e894) {
                                        local_12 = _e701_.y != _e703_.x;
                                    } else {
                                        local_12 = false;
                                    }
                                    bool _e901 = local_12;
                                    local_10 = _e901;
                                } else {
                                    local_10 = true;
                                }
                                bool _e903 = local_10;
                                if (_e903) {
                                    {
                                        gl_Position = metal::float4(0.0, 0.0, 2.0, 1.0);
                                        return;
                                    }
                                }
                                int _e713_ = joint;
                                if (_e713_ == 1) {
                                    {
                                        metal::float3 _e716_ = rgb_1_;
                                        uint _e916 = actorSlot(draw, actorVarying);
                                        metal::float3 _e721_ = actors[_e916].fit;
                                        if (_e716_.x == -3.0) {
                                            local_13 = _e721_.z == 2.0;
                                        } else {
                                            local_13 = false;
                                        }
                                        bool _e929 = local_13;
                                        if (_e929) {
                                            {
                                                metal::float3 _e727_ = pos_2_;
                                                metal::float3 _e735_ = p_1_;
                                                pos_2_.y = _e727_.y - (0.011 * (1.0 - metal::smoothstep(-0.094, -0.054, _e735_.y)));
                                                metal::float3 _e742_ = pos_2_;
                                                pos_2_.z = _e742_.z + 0.004;
                                            }
                                        }
                                        metal::float3 _e746_ = rgb_1_;
                                        metal::float3 _e751_ = rgb_1_;
                                        metal::float3 _e756_ = rgb_1_;
                                        if (_e746_.x == -1.0) {
                                            local_14 = _e751_.y > 0.0;
                                        } else {
                                            local_14 = false;
                                        }
                                        bool _e964 = local_14;
                                        if (!(_e964)) {
                                            local_15 = _e756_.x == -3.0;
                                        } else {
                                            local_15 = true;
                                        }
                                        bool _e972 = local_15;
                                        if (_e972) {
                                            {
                                                metal::float3 _e763_ = pos_2_;
                                                uint _e975 = actorSlot(draw, actorVarying);
                                                metal::float3 _e766_ = actors[_e975].fit;
                                                metal::float3 _e772_ = p_1_;
                                                pos_2_.x = _e763_.x * (1.0 + (_e766_.y * (1.0 - metal::smoothstep(-0.08, 0.014, _e772_.y))));
                                                metal::float3 _e780_ = pos_2_;
                                                uint _e996 = actorSlot(draw, actorVarying);
                                                metal::float2 _e782_ = actors[_e996].groom;
                                                if (_e782_.y == 2.0) {
                                                    local_3_ = 0.91;
                                                } else {
                                                    uint _e1005 = actorSlot(draw, actorVarying);
                                                    metal::float2 _e787_ = actors[_e1005].groom;
                                                    if (_e787_.y == 1.0) {
                                                        local_2_ = 1.043;
                                                    } else {
                                                        local_2_ = 1.0;
                                                    }
                                                    float _e794_ = local_2_;
                                                    local_3_ = _e794_;
                                                }
                                                float _e796_ = local_3_;
                                                pos_2_.y = _e780_.y * _e796_;
                                                uint _e1020 = actorSlot(draw, actorVarying);
                                                metal::float3 _e798_ = actors[_e1020].fit;
                                                uint _e1025 = actorSlot(draw, actorVarying);
                                                metal::float3 _e802_ = actors[_e1025].flutter;
                                                metal::float3 _e809_ = p_1_;
                                                jaw = (_e798_.x * (0.0036 - (0.0014 * _e802_.z))) * metal::smoothstep(0.02, 0.08, _e809_.z);
                                                metal::float3 _e815_ = pos_2_;
                                                float _e817_ = jaw;
                                                metal::float3 _e823_ = p_1_;
                                                pos_2_.y = _e815_.y - (_e817_ * (1.0 - metal::smoothstep(-0.061, -0.054, _e823_.y)));
                                            }
                                        }
                                        metal::float3 _e829_ = st_1_;
                                        if (_e829_.y == 2.0) {
                                            metal::float3 _e834_ = pos_2_;
                                            uint _e1064 = actorSlot(draw, actorVarying);
                                            metal::float3 _e837_ = actors[_e1064].flutter;
                                            float _e840_ = global.time;
                                            metal::float3 _e847_ = p_1_;
                                            pos_2_.x = _e834_.x + (((0.012 * _e837_.x) * metal::sin(_e840_ * 5.7)) * metal::smoothstep(0.01, 0.13, -(_e847_.y)));
                                        }
                                    }
                                }
                                int _e853_ = joint;
                                int _e856_ = joint;
                                int _e860_ = joint;
                                int _e863_ = joint;
                                if (_e853_ >= 5) {
                                    local_16 = _e856_ <= 6;
                                } else {
                                    local_16 = false;
                                }
                                bool _e1100 = local_16;
                                if (!(_e1100)) {
                                    if (_e860_ >= 11) {
                                        local_18 = _e863_ <= 12;
                                    } else {
                                        local_18 = false;
                                    }
                                    bool _e1111 = local_18;
                                    local_17 = _e1111;
                                } else {
                                    local_17 = true;
                                }
                                bool _e1113 = local_17;
                                leg = _e1113;
                                bool _e869_ = leg;
                                if (_e869_) {
                                    {
                                        int _e870_ = joint;
                                        int _e873_ = joint;
                                        if (!((_e870_ == 5))) {
                                            local_19 = _e873_ == 11;
                                        } else {
                                            local_19 = true;
                                        }
                                        bool _e1125 = local_19;
                                        upper = _e1125;
                                        int _e878_ = joint;
                                        if (_e878_ < 8) {
                                            local_4_ = -1.0;
                                        } else {
                                            local_4_ = 1.0;
                                        }
                                        float _e885_ = local_4_;
                                        side_1_ = _e885_;
                                        float _e888_ = side_1_;
                                        bool _e889_ = upper;
                                        if (_e889_) {
                                            uint _e1135 = actorSlot(draw, actorVarying);
                                            metal::float3 _e890_ = actors[_e1135].drive;
                                            local_5_ = _e890_.x;
                                        } else {
                                            uint _e1141 = actorSlot(draw, actorVarying);
                                            metal::float3 _e893_ = actors[_e1141].drive;
                                            uint _e1146 = actorSlot(draw, actorVarying);
                                            metal::float3 _e897_ = actors[_e1146].drive;
                                            local_5_ = (0.46 * _e893_.x) + (0.89 * _e897_.y);
                                        }
                                        float _e902_ = local_5_;
                                        power = metal::max(0.0, _e888_ * _e902_);
                                        metal::float3 _e908_ = p_1_;
                                        bool _e914_ = upper;
                                        if (_e914_) {
                                            local_6_ = 0.209;
                                        } else {
                                            local_6_ = 0.176;
                                        }
                                        float _e918_ = local_6_;
                                        metal::float3 _e919_ = p_1_;
                                        recruitment = metal::smoothstep(0.02, 0.082, -(_e908_.y)) * (1.0 - metal::smoothstep(0.125, _e918_, -(_e919_.y)));
                                        uint _e1182 = actorSlot(draw, actorVarying);
                                        metal::float3 _e926_ = actors[_e1182].fit;
                                        float _e928_ = power;
                                        float _e930_ = recruitment;
                                        strain = (_e926_.x * _e928_) * _e930_;
                                        metal::float3 _e934_ = pos_2_;
                                        float _e936_ = strain;
                                        bool _e937_ = upper;
                                        if (_e937_) {
                                            local_7_ = 0.0017;
                                        } else {
                                            local_7_ = -0.0013;
                                        }
                                        float _e942_ = local_7_;
                                        pos_2_.z = _e934_.z + (_e936_ * _e942_);
                                        metal::float3 _e946_ = pos_2_;
                                        float _e950_ = strain;
                                        pos_2_.x = _e946_.x * (1.0 + (0.011 * _e950_));
                                    }
                                }
                                int _e954_ = joint;
                                if (_e954_ == 10) {
                                    metal::float3 _e958_ = pos_2_;
                                    uint _e1215 = actorSlot(draw, actorVarying);
                                    float _e960_ = actors[_e1215].shifting;
                                    metal::float3 _e965_ = p_1_;
                                    pos_2_.x = _e958_.x - ((_e960_ * 0.009) * metal::smoothstep(0.01, 0.035, _e965_.z));
                                }
                                int _e970_ = joint;
                                int _e973_ = joint;
                                metal::float3 _e977_ = st_1_;
                                if (!((_e970_ == 4))) {
                                    local_20 = _e973_ == 10;
                                } else {
                                    local_20 = true;
                                }
                                bool _e1243 = local_20;
                                if (_e1243) {
                                    local_21 = _e977_.y != 0.0;
                                } else {
                                    local_21 = false;
                                }
                                bool _e1250 = local_21;
                                if (_e1250) {
                                    {
                                        int _e983_ = joint;
                                        if (_e983_ == 4) {
                                            uint _e1255 = actorSlot(draw, actorVarying);
                                            metal::float3 _e986_ = actors[_e1255].flutter;
                                            local_8_ = -(_e986_.y);
                                        } else {
                                            uint _e1262 = actorSlot(draw, actorVarying);
                                            metal::float3 _e989_ = actors[_e1262].flutter;
                                            local_8_ = _e989_.y;
                                        }
                                        float _e992_ = local_8_;
                                        release = metal::max(0.0, _e992_);
                                        metal::float3 _e995_ = pos_2_;
                                        metal::float3 _e997_ = pos_2_;
                                        metal::float3 _e999_ = st_1_;
                                        float _e1001_ = release;
                                        metal::float2 _e1003_ = metal::mix(_e997_.xy, _e999_.yz, metal::float2(_e1001_));
                                        pos_2_.x = _e1003_.x;
                                        pos_2_.y = _e1003_.y;
                                        uint _e1284 = actorSlot(draw, actorVarying);
                                        metal::float2 _e1008_ = actors[_e1284].brakes;
                                        metal::float3 _e1012_ = p_1_;
                                        if (_e1008_.x > 0.0) {
                                            local_22 = _e1012_.z > -0.003;
                                        } else {
                                            local_22 = false;
                                        }
                                        bool _e1299 = local_22;
                                        if (_e1299) {
                                            {
                                                metal::float3 _e1020_ = st_1_;
                                                reach = metal::smoothstep(0.014, 0.084, metal::abs(_e1020_.y));
                                                metal::float3 _e1028_ = p_1_;
                                                uint _e1310 = actorSlot(draw, actorVarying);
                                                metal::float2 _e1031_ = actors[_e1310].brakes;
                                                float _e1035_ = release;
                                                cover = (metal::smoothstep(-0.003, 0.006, _e1028_.z) * _e1031_.x) * (1.0 - _e1035_);
                                                metal::float3 _e1040_ = pos_2_;
                                                float _e1042_ = cover;
                                                float _e1043_ = reach;
                                                uint _e1328 = actorSlot(draw, actorVarying);
                                                metal::float2 _e1047_ = actors[_e1328].brakes;
                                                pos_2_.z = _e1040_.z + ((_e1042_ * _e1043_) * (0.033 + (0.013 * _e1047_.y)));
                                                metal::float3 _e1054_ = pos_2_;
                                                float _e1056_ = cover;
                                                float _e1057_ = reach;
                                                uint _e1346 = actorSlot(draw, actorVarying);
                                                metal::float2 _e1060_ = actors[_e1346].brakes;
                                                pos_2_.y = _e1054_.y + ((_e1056_ * _e1057_) * ((0.043 * _e1060_.y) - 0.008));
                                            }
                                        }
                                    }
                                }
                                metal::float3 _e1067_ = rgb_1_;
                                metal::float3 _e1072_ = rgb_1_;
                                metal::float3 _e1077_ = rgb_1_;
                                if (_e1067_.x == -1.0) {
                                    local_23 = _e1072_.y == 0.0;
                                } else {
                                    local_23 = false;
                                }
                                bool _e1375 = local_23;
                                if (_e1375) {
                                    local_24 = _e1077_.z == 0.0;
                                } else {
                                    local_24 = false;
                                }
                                bool _e1382 = local_24;
                                if (_e1382) {
                                    {
                                        int _e1082_ = joint;
                                        if (_e1082_ == 0) {
                                            metal::float3 _e1087_ = p_1_;
                                            metal::float3 _e1093_ = p_1_;
                                            local_9_ = metal::smoothstep(0.17, 0.26, _e1087_.y) * (1.0 - metal::smoothstep(0.44, 0.54, _e1093_.y));
                                        } else {
                                            metal::float3 _e1103_ = p_1_;
                                            metal::float3 _e1111_ = p_1_;
                                            local_9_ = (0.37 * metal::smoothstep(-0.16, -0.095, _e1103_.y)) * (1.0 - metal::smoothstep(-0.082, 0.03, _e1111_.y));
                                        }
                                        float _e1117_ = local_9_;
                                        slack = _e1117_;
                                        metal::float3 _e1119_ = pos_2_;
                                        metal::float3 _e1123_ = pos_2_;
                                        float _e1128_ = global.time;
                                        uint _e1425 = actorSlot(draw, actorVarying);
                                        metal::float3 _e1132_ = actors[_e1425].drive;
                                        metal::float3 _e1137_ = pos_2_;
                                        float _e1141_ = global.time;
                                        ripple = metal::sin((((_e1119_.x * 87.0) + (_e1123_.y * 51.0)) + (_e1128_ * 17.0)) + _e1132_.x) + (0.46 * metal::sin((_e1137_.z * 102.0) - (_e1141_ * 24.0)));
                                        float _e1149_ = slack;
                                        uint _e1458 = actorSlot(draw, actorVarying);
                                        metal::float3 _e1152_ = actors[_e1458].flutter;
                                        metal::float4 _e1159_ = global.weather;
                                        cloth = (_e1149_ * (1.0 - (0.41 * _e1152_.z))) * (1.0 - (0.62 * _e1159_.x));
                                        metal::float3 _e1165_ = pos_2_;
                                        metal::float3 _e1166_ = N;
                                        uint _e1481 = actorSlot(draw, actorVarying);
                                        metal::float3 _e1167_ = actors[_e1481].flutter;
                                        float _e1171_ = cloth;
                                        float _e1173_ = ripple;
                                        pos_2_ = _e1165_ + (_e1166_ * (((_e1167_.x * 0.00175) * _e1171_) * _e1173_));
                                        int _e1177_ = joint;
                                        if (_e1177_ == 0) {
                                            {
                                                metal::float3 _e1180_ = p_1_;
                                                metal::float3 _e1185_ = p_1_;
                                                uint _e1502 = actorSlot(draw, actorVarying);
                                                metal::float3 _e1191_ = actors[_e1502].drive;
                                                metal::float3 _e1194_ = p_1_;
                                                fold = ((_e1180_.y - 0.255) - (0.47 * metal::abs(_e1185_.x))) + ((0.008 * _e1191_.x) * _e1194_.x);
                                                float _e1202_ = fold;
                                                float _e1206_ = cloth;
                                                metal::float3 _e1210_ = p_1_;
                                                wrinkle = ((1.0 - metal::smoothstep(0.0, 0.033, metal::abs(_e1202_))) * _e1206_) * metal::smoothstep(0.04, 0.12, metal::abs(_e1210_.x));
                                                metal::float3 _e1216_ = pos_2_;
                                                metal::float3 _e1217_ = N;
                                                float _e1218_ = wrinkle;
                                                pos_2_ = _e1216_ + ((_e1217_ * _e1218_) * 0.0021);
                                                metal::float3 _e1224_ = N;
                                                float _e1226_ = wrinkle;
                                                float _e1227_ = fold;
                                                N.y = _e1224_.y + (_e1226_ * metal::clamp(_e1227_ * 123.0, -0.14, 0.14));
                                            }
                                        }
                                    }
                                }
                                int _e1236_ = joint;
                                uint _e1563 = actorSlot(draw, actorVarying);
                                metal::float4x4 _e1238_ = actors[_e1563].bones.inner[_e1236_];
                                b = _e1238_;
                                metal::float4x4 _e1240_ = b;
                                metal::float3 _e1241_ = pos_2_;
                                pos_2_ = (_e1240_ * metal::float4(_e1241_.x, _e1241_.y, _e1241_.z, 1.0)).xyz;
                                int _e1249_ = global.castShadow;
                                if (_e1249_ == 0) {
                                    {
                                        metal::float4x4 _e1252_ = b;
                                        orientation = metal::float3x3(_e1252_[0].xyz, _e1252_[1].xyz, _e1252_[2].xyz);
                                        metal::float4 _e1265_ = b[0];
                                        metal::float4 _e1269_ = b[0];
                                        metal::float4 _e1274_ = b[1];
                                        metal::float4 _e1278_ = b[1];
                                        metal::float4 _e1283_ = b[2];
                                        metal::float4 _e1287_ = b[2];
                                        squares = metal::float3(metal::dot(_e1265_.xyz, _e1269_.xyz), metal::dot(_e1274_.xyz, _e1278_.xyz), metal::dot(_e1283_.xyz, _e1287_.xyz));
                                        metal::float3x3 _e1292_ = orientation;
                                        metal::float3 _e1293_ = N;
                                        metal::float3 _e1294_ = squares;
                                        N = _e1292_ * (_e1293_ / metal::max(_e1294_, metal::float3(0.001)));
                                        int _e1300_ = joint;
                                        int _e1303_ = joint;
                                        int _e1307_ = joint;
                                        int _e1311_ = joint;
                                        if (!((_e1300_ == 2))) {
                                            local_25 = _e1303_ == 3;
                                        } else {
                                            local_25 = true;
                                        }
                                        bool _e1634 = local_25;
                                        if (!(_e1634)) {
                                            local_26 = _e1307_ == 8;
                                        } else {
                                            local_26 = true;
                                        }
                                        bool _e1641 = local_26;
                                        if (!(_e1641)) {
                                            local_27 = _e1311_ == 9;
                                        } else {
                                            local_27 = true;
                                        }
                                        bool _e1648 = local_27;
                                        arm = _e1648;
                                        int _e1316_ = joint;
                                        int _e1319_ = joint;
                                        int _e1323_ = joint;
                                        metal::float3 _e1327_ = rgb_1_;
                                        metal::float3 _e1333_ = rgb_1_;
                                        metal::float3 _e1338_ = rgb_1_;
                                        if (!((_e1316_ == 0))) {
                                            local_28 = _e1319_ == 2;
                                        } else {
                                            local_28 = true;
                                        }
                                        bool _e1666 = local_28;
                                        if (!(_e1666)) {
                                            local_29 = _e1323_ == 8;
                                        } else {
                                            local_29 = true;
                                        }
                                        bool _e1673 = local_29;
                                        if (_e1673) {
                                            local_30 = _e1327_.x == -1.0;
                                        } else {
                                            local_30 = false;
                                        }
                                        bool _e1680 = local_30;
                                        if (_e1680) {
                                            local_31 = _e1333_.y == 0.0;
                                        } else {
                                            local_31 = false;
                                        }
                                        bool _e1687 = local_31;
                                        if (_e1687) {
                                            local_32 = _e1338_.z == 0.0;
                                        } else {
                                            local_32 = false;
                                        }
                                        bool _e1694 = local_32;
                                        if (_e1694) {
                                            {
                                                metal::float3 _e1344_ = pos_2_;
                                                if (_e1344_.x < 0.0) {
                                                    local_10_ = 2;
                                                } else {
                                                    local_10_ = 8;
                                                }
                                                int _e1351_ = local_10_;
                                                uint _e1703 = actorSlot(draw, actorVarying);
                                                metal::float4 _e1354_ = actors[_e1703].bones.inner[_e1351_][3];
                                                pivot = _e1354_.xyz;
                                                metal::float3 _e1357_ = pos_2_;
                                                metal::float3 _e1358_ = pivot;
                                                q_1_ = _e1357_ - _e1358_;
                                                metal::float3 _e1364_ = q_1_;
                                                t = 1.0 - metal::smoothstep(0.065, 0.128, metal::length(_e1364_));
                                                metal::float3 _e1369_ = q_1_;
                                                uint _e1722 = actorSlot(draw, actorVarying);
                                                metal::float4 _e1374_ = actors[_e1722].bones.inner[0][1];
                                                cap = _e1369_ + (_e1374_.xyz * 0.036);
                                                metal::float3 _e1381_ = cap;
                                                cap.x = _e1381_.x * 0.79;
                                                metal::float3 _e1385_ = cap;
                                                metal::float3 _e1387_ = cap;
                                                metal::float3 _e1388_ = cap;
                                                cap = _e1385_ * metal::rsqrt(metal::max(0.0001, metal::dot(_e1387_, _e1388_)));
                                                metal::float3 _e1393_ = N;
                                                metal::float3 _e1394_ = cap;
                                                float _e1395_ = t;
                                                metal::float3 _e1399_ = N;
                                                metal::float3 _e1400_ = cap;
                                                N = metal::mix(_e1393_, _e1394_, metal::float3(_e1395_ * metal::smoothstep(-0.15, 0.68, metal::dot(_e1399_, _e1400_))));
                                            }
                                        }
                                        bool _e1406_ = leg;
                                        bool _e1407_ = arm;
                                        metal::float3 _e1409_ = rgb_1_;
                                        metal::float3 _e1415_ = rgb_1_;
                                        if (!(_e1406_)) {
                                            local_33 = _e1407_;
                                        } else {
                                            local_33 = true;
                                        }
                                        bool _e1770 = local_33;
                                        if (_e1770) {
                                            local_34 = _e1409_.x == -1.0;
                                        } else {
                                            local_34 = false;
                                        }
                                        bool _e1777 = local_34;
                                        if (_e1777) {
                                            local_35 = _e1415_.y > 0.0;
                                        } else {
                                            local_35 = false;
                                        }
                                        bool _e1784 = local_35;
                                        if (_e1784) {
                                            {
                                                int _e1420_ = joint;
                                                if (_e1420_ < 8) {
                                                    local_11_ = 3;
                                                } else {
                                                    local_11_ = 9;
                                                }
                                                int _e1426_ = local_11_;
                                                bool _e1427_ = leg;
                                                if (_e1427_) {
                                                    local_12_ = 3;
                                                } else {
                                                    local_12_ = 0;
                                                }
                                                int _e1431_ = local_12_;
                                                lower = as_type<int>(as_type<uint>(_e1426_) + as_type<uint>(_e1431_));
                                                metal::float3 _e1434_ = pos_2_;
                                                int _e1436_ = lower;
                                                uint _e1799 = actorSlot(draw, actorVarying);
                                                metal::float4 _e1439_ = actors[_e1799].bones.inner[_e1436_][3];
                                                q_2_ = _e1434_ - _e1439_.xyz;
                                                metal::float3 _e1443_ = q_2_;
                                                dist = metal::length(_e1443_);
                                                float _e1446_ = dist;
                                                if (_e1446_ < 0.114) {
                                                    {
                                                        int _e1450_ = lower;
                                                        uint _e1814 = actorSlot(draw, actorVarying);
                                                        metal::float4 _e1455_ = actors[_e1814].bones.inner[as_type<int>(as_type<uint>(_e1450_) - as_type<uint>(1))][1];
                                                        a = metal::normalize(_e1455_.xyz);
                                                        int _e1460_ = lower;
                                                        uint _e1826 = actorSlot(draw, actorVarying);
                                                        metal::float4 _e1463_ = actors[_e1826].bones.inner[_e1460_][1];
                                                        b_1_ = -(metal::normalize(_e1463_.xyz));
                                                        metal::float3 _e1468_ = q_2_;
                                                        metal::float3 _e1469_ = a;
                                                        metal::float3 _e1471_ = a;
                                                        metal::float3 _e1472_ = q_2_;
                                                        u = _e1468_ - (_e1469_ * metal::max(0.0, metal::dot(_e1471_, _e1472_)));
                                                        metal::float3 _e1478_ = q_2_;
                                                        metal::float3 _e1479_ = b_1_;
                                                        metal::float3 _e1481_ = b_1_;
                                                        metal::float3 _e1482_ = q_2_;
                                                        v = _e1478_ - (_e1479_ * metal::max(0.0, metal::dot(_e1481_, _e1482_)));
                                                        metal::float3 _e1488_ = u;
                                                        metal::float3 _e1489_ = v;
                                                        metal::float3 _e1493_ = u;
                                                        metal::float3 _e1495_ = v;
                                                        bend = metal::mix(_e1488_, _e1489_, metal::float3(metal::smoothstep(-0.03, 0.03, metal::length(_e1493_) - metal::length(_e1495_))));
                                                        bool _e1503_ = leg;
                                                        if (_e1503_) {
                                                            local_13_ = 0.062;
                                                        } else {
                                                            local_13_ = 0.049;
                                                        }
                                                        float _e1507_ = local_13_;
                                                        bool _e1508_ = leg;
                                                        if (_e1508_) {
                                                            local_14_ = 0.114;
                                                        } else {
                                                            local_14_ = 0.09;
                                                        }
                                                        float _e1512_ = local_14_;
                                                        float _e1513_ = dist;
                                                        blend = 1.0 - metal::smoothstep(_e1507_, _e1512_, _e1513_);
                                                        metal::float3 _e1517_ = N;
                                                        metal::float3 _e1518_ = bend;
                                                        metal::float3 _e1519_ = bend;
                                                        metal::float3 _e1520_ = bend;
                                                        float _e1526_ = blend;
                                                        N = metal::mix(_e1517_, _e1518_ * metal::rsqrt(metal::max(metal::dot(_e1519_, _e1520_), 0.00001)), metal::float3(_e1526_));
                                                    }
                                                }
                                            }
                                        }
                                        int _e1529_ = joint;
                                        int _e1532_ = joint;
                                        int _e1536_ = joint;
                                        metal::float3 _e1540_ = rgb_1_;
                                        metal::float3 _e1545_ = rgb_1_;
                                        metal::float3 _e1550_ = rgb_1_;
                                        if (!((_e1529_ == 0))) {
                                            local_36 = _e1532_ == 5;
                                        } else {
                                            local_36 = true;
                                        }
                                        bool _e1908 = local_36;
                                        if (!(_e1908)) {
                                            local_37 = _e1536_ == 11;
                                        } else {
                                            local_37 = true;
                                        }
                                        bool _e1915 = local_37;
                                        if (_e1915) {
                                            local_38 = _e1540_.z > 0.1;
                                        } else {
                                            local_38 = false;
                                        }
                                        bool _e1922 = local_38;
                                        if (_e1922) {
                                            local_39 = _e1545_.x < 0.1;
                                        } else {
                                            local_39 = false;
                                        }
                                        bool _e1929 = local_39;
                                        if (_e1929) {
                                            local_40 = _e1550_.x > 0.0;
                                        } else {
                                            local_40 = false;
                                        }
                                        bool _e1936 = local_40;
                                        if (_e1936) {
                                            {
                                                metal::float3 _e1555_ = pos_2_;
                                                uint _e1939 = actorSlot(draw, actorVarying);
                                                metal::float4 _e1560_ = actors[_e1939].bones.inner[0][3];
                                                hip = _e1555_ - _e1560_.xyz;
                                                metal::float3 _e1564_ = hip;
                                                metal::float3 _e1565_ = hip;
                                                seat = _e1564_ - metal::float3(metal::clamp(_e1565_.x, -0.051, 0.051), 0.015, 0.008);
                                                metal::float3 _e1576_ = seat;
                                                metal::float3 _e1578_ = seat;
                                                metal::float3 _e1579_ = seat;
                                                seatNormal = _e1576_ * metal::rsqrt(metal::max(0.0001, metal::dot(_e1578_, _e1579_)));
                                                int _e1585_ = joint;
                                                if (_e1585_ == 0) {
                                                    metal::float3 _e1592_ = p_1_;
                                                    local_15_ = 1.0 - metal::smoothstep(-0.025, 0.07, _e1592_.y);
                                                } else {
                                                    metal::float3 _e1600_ = p_1_;
                                                    local_15_ = metal::smoothstep(-0.118, -0.028, _e1600_.y);
                                                }
                                                float _e1604_ = local_15_;
                                                blend_1_ = _e1604_;
                                                metal::float3 _e1606_ = N;
                                                metal::float3 _e1607_ = seatNormal;
                                                float _e1608_ = blend_1_;
                                                metal::float3 _e1612_ = N;
                                                metal::float3 _e1613_ = seatNormal;
                                                N = metal::mix(_e1606_, _e1607_, metal::float3(_e1608_ * metal::smoothstep(-0.45, 0.14, metal::dot(_e1612_, _e1613_))));
                                            }
                                        }
                                        kind = 14;
                                        metal::float3 _e1620_ = rgb_1_;
                                        if (_e1620_.x == -1.0) {
                                            {
                                                metal::float3 _e1625_ = rgb_1_;
                                                if (_e1625_.y > 0.0) {
                                                    {
                                                        kind = 15;
                                                        uint _e2013 = actorSlot(draw, actorVarying);
                                                        metal::float3 _e1630_ = actors[_e2013].complexion;
                                                        metal::float3 _e1631_ = rgb_1_;
                                                        metal::float3 _e1635_ = rgb_1_;
                                                        metal::float3 _e1640_ = rgb_1_;
                                                        metal::float3 _e1646_ = rgb_1_;
                                                        tint = (_e1630_ * _e1631_.y) * metal::float3(1.0 + _e1635_.z, 0.98 - (0.31 * _e1640_.z), 0.97 - (0.21 * _e1646_.z));
                                                        int _e1652_ = joint;
                                                        if (_e1652_ == 1) {
                                                            {
                                                                metal::float3 _e1655_ = tint;
                                                                metal::float3 _e1663_ = p_1_;
                                                                tint = _e1655_ * (0.65 + (0.35 * (1.0 - metal::smoothstep(-0.049, -0.013, _e1663_.y))));
                                                                metal::float3 _e1670_ = tint;
                                                                metal::float3 _e1675_ = p_1_;
                                                                metal::float3 _e1684_ = p_1_;
                                                                tint = _e1670_ * (1.0 - ((0.16 * metal::smoothstep(0.042, 0.056, _e1675_.z)) * (1.0 - metal::smoothstep(-0.101, -0.08, _e1684_.y))));
                                                            }
                                                        } else {
                                                            int _e1691_ = joint;
                                                            if (_e1691_ == 0) {
                                                                metal::float3 _e1694_ = tint;
                                                                metal::float3 _e1699_ = p_1_;
                                                                tint = _e1694_ * (0.65 + (0.24 * metal::smoothstep(0.55, 0.595, _e1699_.y)));
                                                            } else {
                                                                int _e1705_ = joint;
                                                                int _e1708_ = joint;
                                                                if (!((_e1705_ == 2))) {
                                                                    local_41 = _e1708_ == 8;
                                                                } else {
                                                                    local_41 = true;
                                                                }
                                                                bool _e2112 = local_41;
                                                                if (_e2112) {
                                                                    metal::float3 _e1712_ = tint;
                                                                    metal::float3 _e1717_ = p_1_;
                                                                    tint = _e1712_ * (0.72 + (0.28 * metal::smoothstep(0.18, 0.213, -(_e1717_.y))));
                                                                } else {
                                                                    int _e1724_ = joint;
                                                                    int _e1727_ = joint;
                                                                    if (!((_e1724_ == 5))) {
                                                                        local_42 = _e1727_ == 11;
                                                                    } else {
                                                                        local_42 = true;
                                                                    }
                                                                    bool _e2138 = local_42;
                                                                    if (_e2138) {
                                                                        metal::float3 _e1731_ = tint;
                                                                        metal::float3 _e1736_ = p_1_;
                                                                        tint = _e1731_ * (0.74 + (0.26 * metal::smoothstep(0.219, 0.249, -(_e1736_.y))));
                                                                    } else {
                                                                        int _e1743_ = joint;
                                                                        int _e1746_ = joint;
                                                                        if (!((_e1743_ == 6))) {
                                                                            local_43 = _e1746_ == 12;
                                                                        } else {
                                                                            local_43 = true;
                                                                        }
                                                                        bool _e2164 = local_43;
                                                                        if (_e2164) {
                                                                            metal::float3 _e1750_ = tint;
                                                                            metal::float3 _e1755_ = p_1_;
                                                                            tint = _e1750_ * (1.0 - (0.18 * metal::smoothstep(0.155, 0.18, -(_e1755_.y))));
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                } else {
                                                    metal::float3 _e1762_ = rgb_1_;
                                                    if (_e1762_.z > 1.0) {
                                                        {
                                                            kind = 44;
                                                            uint _e2188 = actorSlot(draw, actorVarying);
                                                            metal::float3 _e1767_ = actors[_e2188].shoe;
                                                            tint = _e1767_;
                                                        }
                                                    } else {
                                                        metal::float3 _e1768_ = rgb_1_;
                                                        if (_e1768_.z > 0.0) {
                                                            {
                                                                kind = 47;
                                                                uint _e2201 = actorSlot(draw, actorVarying);
                                                                metal::float3 _e1773_ = actors[_e2201].helmet;
                                                                tint = _e1773_;
                                                            }
                                                        } else {
                                                            {
                                                                kind = 17;
                                                                uint _e2209 = actorSlot(draw, actorVarying);
                                                                metal::float3 _e1775_ = actors[_e2209].jersey;
                                                                tint = _e1775_;
                                                                metal::float3 _e1776_ = p_1_;
                                                                metal::float3 _e1778_ = p_1_;
                                                                int _e1780_ = joint;
                                                                if (_e1780_ == 0) {
                                                                    local_16_ = -0.195;
                                                                } else {
                                                                    local_16_ = 0.26;
                                                                }
                                                                float _e1787_ = local_16_;
                                                                uv = metal::float2(_e1776_.x, _e1778_.y + _e1787_);
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        } else {
                                            metal::float3 _e1790_ = rgb_1_;
                                            if (_e1790_.x == -2.0) {
                                                {
                                                    kind = 33;
                                                    metal::float3 _e1796_ = rgb_1_;
                                                    uv = _e1796_.yz;
                                                }
                                            } else {
                                                metal::float3 _e1798_ = rgb_1_;
                                                metal::float3 _e1803_ = rgb_1_;
                                                if (!((_e1798_.x == -3.0))) {
                                                    local_44 = _e1803_.x == -5.0;
                                                } else {
                                                    local_44 = true;
                                                }
                                                bool _e2254 = local_44;
                                                if (_e2254) {
                                                    {
                                                        uint _e2256 = actorSlot(draw, actorVarying);
                                                        metal::float3 _e1809_ = actors[_e2256].hairColor;
                                                        uint _e2261 = actorSlot(draw, actorVarying);
                                                        metal::float3 _e1810_ = actors[_e2261].complexion;
                                                        metal::float3 _e1811_ = rgb_1_;
                                                        uint _e2268 = actorSlot(draw, actorVarying);
                                                        metal::float3 _e1816_ = actors[_e2268].fit;
                                                        if (_e1811_.x == -3.0) {
                                                            local_45 = _e1816_.z == 1.0;
                                                        } else {
                                                            local_45 = false;
                                                        }
                                                        bool _e2281 = local_45;
                                                        if (_e2281) {
                                                            local_17_ = 0.45;
                                                        } else {
                                                            local_17_ = 0.05;
                                                        }
                                                        float _e1824_ = local_17_;
                                                        tint = metal::mix(_e1809_, _e1810_, metal::float3(_e1824_));
                                                        metal::float3 _e1827_ = p_1_;
                                                        metal::float3 _e1830_ = p_1_;
                                                        metal::float3 _e1834_ = p_1_;
                                                        uv = metal::float2(_e1827_.x + (0.39 * _e1830_.z), _e1834_.y);
                                                        kind = 64;
                                                    }
                                                } else {
                                                    metal::float3 _e1838_ = rgb_1_;
                                                    if (_e1838_.x == -4.0) {
                                                        {
                                                            kind = 42;
                                                            uint _e2312 = actorSlot(draw, actorVarying);
                                                            metal::float3 _e1844_ = actors[_e2312].shades;
                                                            tint = _e1844_;
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        uint _e2318 = actorSlot(draw, actorVarying);
                                        metal::float4 _e1845_ = actors[_e2318].trim;
                                        metal::float3 _e1849_ = rgb_1_;
                                        metal::float3 _e1854_ = rgb_1_;
                                        int _e1859_ = joint;
                                        if (_e1845_.w > 0.0) {
                                            local_46 = _e1849_.x == 1.0;
                                        } else {
                                            local_46 = false;
                                        }
                                        bool _e2336 = local_46;
                                        if (_e2336) {
                                            local_47 = _e1854_.z == 1.0;
                                        } else {
                                            local_47 = false;
                                        }
                                        bool _e2343 = local_47;
                                        if (_e2343) {
                                            local_48 = _e1859_ != 1;
                                        } else {
                                            local_48 = false;
                                        }
                                        bool _e2349 = local_48;
                                        if (_e2349) {
                                            uint _e2351 = actorSlot(draw, actorVarying);
                                            metal::float4 _e1863_ = actors[_e2351].trim;
                                            tint = _e1863_.xyz;
                                        }
                                        bool _e1865_ = leg;
                                        bool _e1866_ = arm;
                                        metal::float3 _e1868_ = pos_2_;
                                        metal::float3 _e1870_ = N;
                                        if (!(_e1865_)) {
                                            local_49 = _e1866_;
                                        } else {
                                            local_49 = true;
                                        }
                                        bool _e2366 = local_49;
                                        if (_e2366) {
                                            local_50 = (_e1868_.x * _e1870_.x) < 0.0;
                                        } else {
                                            local_50 = false;
                                        }
                                        bool _e2375 = local_50;
                                        if (_e2375) {
                                            {
                                                bool _e1876_ = leg;
                                                if (_e1876_) {
                                                    metal::float3 _e1880_ = pos_2_;
                                                    local_18_ = 1.0 - metal::smoothstep(0.025, 0.091, metal::abs(_e1880_.x));
                                                } else {
                                                    metal::float3 _e1887_ = pos_2_;
                                                    local_18_ = metal::smoothstep(0.88, 1.23, _e1887_.y);
                                                }
                                                float _e1891_ = local_18_;
                                                occluded = _e1891_;
                                                metal::float3 _e1893_ = tint;
                                                float _e1896_ = occluded;
                                                tint = _e1893_ * (1.0 - (0.23 * _e1896_));
                                            }
                                        }
                                        int _e1900_ = kind;
                                        if (_e1900_ == 17) {
                                            {
                                                metal::float3 _e1903_ = pos_2_;
                                                uint _e2406 = actorSlot(draw, actorVarying);
                                                metal::float4x4 _e1906_ = actors[_e2406].bones.inner[0];
                                                metal::float3 _e1907_ = pos_2_;
                                                pit = _e1903_ - (_e1906_ * metal::float4(metal::sign(_e1907_.x) * 0.144, 0.41, 0.003, 1.0)).xyz;
                                                metal::float3 _e1923_ = pit;
                                                metal::float3 _e1924_ = pit;
                                                underarm = 1.0 - metal::smoothstep(0.0006, 0.012, metal::dot(_e1923_, _e1924_));
                                                metal::float3 _e1929_ = tint;
                                                float _e1932_ = underarm;
                                                tint = _e1929_ * (1.0 - (0.29 * _e1932_));
                                            }
                                        }
                                    }
                                }
                            }
                        } else {
                            int _e1936_ = int(modelActor);
                            if (_e1936_ == 1) {
                                {
                                    int _e1939_ = kind;
                                    part = _e1939_;
                                    metal::float3 _e1941_ = rgb_1_;
                                    if (_e1941_.x < 0.0) {
                                        local_20_ = 46;
                                    } else {
                                        metal::float3 _e1946_ = rgb_1_;
                                        metal::float3 _e1950_ = rgb_1_;
                                        if (_e1946_.x > 0.55) {
                                            local_51 = _e1950_.x < 0.59;
                                        } else {
                                            local_51 = false;
                                        }
                                        bool _e2466 = local_51;
                                        if (_e2466) {
                                            local_19_ = 43;
                                        } else {
                                            local_19_ = 44;
                                        }
                                        int _e1958_ = local_19_;
                                        local_20_ = _e1958_;
                                    }
                                    int _e1960_ = local_20_;
                                    kind = _e1960_;
                                    metal::float3 _e1961_ = rgb_1_;
                                    if (_e1961_.x < 0.0) {
                                        uint _e2478 = actorSlot(draw, actorVarying);
                                        metal::float3 _e1965_ = actors[_e2478].paint;
                                        tint = _e1965_;
                                    }
                                    int _e1966_ = part;
                                    if (_e1966_ == 35) {
                                        {
                                            uint _e2487 = actorSlot(draw, actorVarying);
                                            metal::float3 _e1969_ = actors[_e2487].drive;
                                            uint _e2492 = actorSlot(draw, actorVarying);
                                            metal::float3 _e1971_ = actors[_e2492].drive;
                                            uint _e2497 = actorSlot(draw, actorVarying);
                                            metal::float3 _e1973_ = actors[_e2497].drive;
                                            uint _e2502 = actorSlot(draw, actorVarying);
                                            metal::float3 _e1976_ = actors[_e2502].drive;
                                            crank = metal::float2x2(metal::float2(_e1969_.x, _e1971_.y), metal::float2(-(_e1973_.y), _e1976_.x));
                                            metal::float3 _e1982_ = p_1_;
                                            section = _e1982_.yz - metal::float2(0.277, 0.0);
                                            metal::float3 _e1989_ = st_1_;
                                            if (_e1989_.x > 0.0) {
                                                metal::float2 _e1994_ = section;
                                                uint _e2528 = actorSlot(draw, actorVarying);
                                                metal::float4 _e1996_ = actors[_e2528].bikeSet;
                                                section.y = _e1994_.y * _e1996_.x;
                                            } else {
                                                metal::float2 _e1999_ = section;
                                                uint _e2538 = actorSlot(draw, actorVarying);
                                                metal::float4 _e2001_ = actors[_e2538].bikeSet;
                                                metal::float2 _e2007_ = section;
                                                section = _e1999_ * (1.0 + ((_e2001_.y - 1.0) * metal::smoothstep(0.019, 0.044, metal::length(_e2007_))));
                                            }
                                            metal::float3 _e2013_ = pos_2_;
                                            metal::float2x2 _e2015_ = crank;
                                            metal::float2 _e2016_ = section;
                                            metal::float2 _e2021_ = (_e2015_ * _e2016_) + metal::float2(0.277, 0.0);
                                            pos_2_.y = _e2021_.x;
                                            pos_2_.z = _e2021_.y;
                                            metal::float3 _e2026_ = N;
                                            metal::float2x2 _e2028_ = crank;
                                            metal::float3 _e2029_ = N;
                                            metal::float2 _e2031_ = _e2028_ * _e2029_.yz;
                                            N.y = _e2031_.x;
                                            N.z = _e2031_.y;
                                        }
                                    } else {
                                        int _e2036_ = part;
                                        int _e2039_ = part;
                                        if (!((_e2036_ == 8))) {
                                            local_52 = _e2039_ == 55;
                                        } else {
                                            local_52 = true;
                                        }
                                        bool _e2589 = local_52;
                                        if (_e2589) {
                                            {
                                                int _e2043_ = part;
                                                uint _e2592 = actorSlot(draw, actorVarying);
                                                metal::float2 _e2046_ = actors[_e2592].equipment;
                                                uint _e2597 = actorSlot(draw, actorVarying);
                                                metal::float2 _e2050_ = actors[_e2597].equipment;
                                                int _e2055_ = global.castShadow;
                                                if (_e2043_ == 55) {
                                                    if (!((_e2046_.y == 0.0))) {
                                                        local_54 = _e2050_.y == 5.0;
                                                    } else {
                                                        local_54 = true;
                                                    }
                                                    bool _e2618 = local_54;
                                                    if (!(_e2618)) {
                                                        local_55 = _e2055_ == 1;
                                                    } else {
                                                        local_55 = true;
                                                    }
                                                    bool _e2625 = local_55;
                                                    local_53 = _e2625;
                                                } else {
                                                    local_53 = false;
                                                }
                                                bool _e2627 = local_53;
                                                if (_e2627) {
                                                    {
                                                        gl_Position = metal::float4(0.0, 0.0, 2.0, 1.0);
                                                        return;
                                                    }
                                                }
                                                metal::float3 _e2066_ = st_1_;
                                                axle = metal::float2(0.342, _e2066_.x);
                                                metal::float3 _e2070_ = pos_2_;
                                                metal::float2 _e2072_ = axle;
                                                radius = metal::length(_e2070_.yz - _e2072_);
                                                uint _e2645 = actorSlot(draw, actorVarying);
                                                metal::float2 _e2076_ = actors[_e2645].equipment;
                                                if (_e2076_.y == 4.0) {
                                                    local_23_ = 0.282;
                                                } else {
                                                    uint _e2654 = actorSlot(draw, actorVarying);
                                                    metal::float2 _e2081_ = actors[_e2654].equipment;
                                                    if (_e2081_.y == 3.0) {
                                                        local_22_ = 0.259;
                                                    } else {
                                                        uint _e2663 = actorSlot(draw, actorVarying);
                                                        metal::float2 _e2086_ = actors[_e2663].equipment;
                                                        if (_e2086_.y == 5.0) {
                                                            local_21_ = 0.297;
                                                        } else {
                                                            local_21_ = 0.267;
                                                        }
                                                        float _e2093_ = local_21_;
                                                        local_22_ = _e2093_;
                                                    }
                                                    float _e2095_ = local_22_;
                                                    local_23_ = _e2095_;
                                                }
                                                float _e2097_ = local_23_;
                                                inner = _e2097_;
                                                uint _e2676 = actorSlot(draw, actorVarying);
                                                metal::float2 _e2099_ = actors[_e2676].equipment;
                                                metal::float3 _e2103_ = st_1_;
                                                if (_e2099_.y == 2.0) {
                                                    local_56 = _e2103_.x < 0.0;
                                                } else {
                                                    local_56 = false;
                                                }
                                                bool _e2691 = local_56;
                                                if (_e2691) {
                                                    local_25_ = 0.94;
                                                } else {
                                                    uint _e2694 = actorSlot(draw, actorVarying);
                                                    metal::float2 _e2109_ = actors[_e2694].equipment;
                                                    if (_e2109_.y == 0.0) {
                                                        local_24_ = 0.0;
                                                    } else {
                                                        float _e2115_ = inner;
                                                        local_24_ = 1.0 - (_e2115_ / 0.293);
                                                    }
                                                    float _e2120_ = local_24_;
                                                    local_25_ = _e2120_;
                                                }
                                                float _e2122_ = local_25_;
                                                sink = _e2122_;
                                                metal::float3 _e2124_ = st_1_;
                                                if (_e2124_.y > 0.0) {
                                                    metal::float3 _e2128_ = pos_2_;
                                                    metal::float2 _e2130_ = axle;
                                                    metal::float3 _e2131_ = pos_2_;
                                                    metal::float2 _e2133_ = axle;
                                                    float _e2136_ = sink;
                                                    metal::float3 _e2137_ = st_1_;
                                                    metal::float2 _e2142_ = _e2130_ + ((_e2131_.yz - _e2133_) * (1.0 - (_e2136_ * _e2137_.y)));
                                                    pos_2_.y = _e2142_.x;
                                                    pos_2_.z = _e2142_.y;
                                                }
                                                metal::float3 _e2147_ = st_1_;
                                                uint _e2736 = actorSlot(draw, actorVarying);
                                                metal::float2 _e2151_ = actors[_e2736].equipment;
                                                if (_e2147_.y > 0.0) {
                                                    local_57 = _e2151_.y == 3.0;
                                                } else {
                                                    local_57 = false;
                                                }
                                                bool _e2749 = local_57;
                                                if (_e2749) {
                                                    tint = metal::float3(0.99, 0.68, 0.106);
                                                }
                                                int _e2160_ = part;
                                                if (_e2160_ == 55) {
                                                    {
                                                        float _e2164_ = inner;
                                                        mid = 0.5 * (_e2164_ + 0.323);
                                                        float _e2171_ = inner;
                                                        tall = 0.4 * (0.323 - _e2171_);
                                                        metal::float3 _e2175_ = pos_2_;
                                                        metal::float2 _e2177_ = axle;
                                                        metal::float3 _e2178_ = pos_2_;
                                                        metal::float2 _e2180_ = axle;
                                                        float _e2182_ = radius;
                                                        float _e2187_ = mid;
                                                        float _e2188_ = radius;
                                                        float _e2193_ = tall;
                                                        metal::float2 _e2197_ = _e2177_ + (((_e2178_.yz - _e2180_) / metal::float2(metal::max(_e2182_, 0.001))) * (_e2187_ + (((_e2188_ - 0.287) / 0.041) * _e2193_)));
                                                        pos_2_.y = _e2197_.x;
                                                        pos_2_.z = _e2197_.y;
                                                        uint _e2795 = actorSlot(draw, actorVarying);
                                                        metal::float3 _e2202_ = actors[_e2795].accessory;
                                                        if (_e2202_.x == 1.0) {
                                                            tint = metal::float3(0.15, 0.16, 0.185);
                                                        }
                                                        uint _e2808 = actorSlot(draw, actorVarying);
                                                        metal::float3 _e2210_ = actors[_e2808].accessory;
                                                        if (_e2210_.x == 2.0) {
                                                            tint = metal::float3(0.86, 0.64, 0.27);
                                                        }
                                                    }
                                                } else {
                                                    {
                                                        uint _e2821 = actorSlot(draw, actorVarying);
                                                        metal::float2 _e2218_ = actors[_e2821].equipment;
                                                        float _e2222_ = radius;
                                                        float _e2226_ = radius;
                                                        metal::float3 _e2230_ = rgb_1_;
                                                        metal::float3 _e2235_ = rgb_1_;
                                                        if (_e2218_.y == 5.0) {
                                                            local_58 = _e2222_ > 0.285;
                                                        } else {
                                                            local_58 = false;
                                                        }
                                                        bool _e2839 = local_58;
                                                        if (_e2839) {
                                                            local_59 = _e2226_ < 0.328;
                                                        } else {
                                                            local_59 = false;
                                                        }
                                                        bool _e2845 = local_59;
                                                        if (_e2845) {
                                                            local_60 = _e2230_.x > 0.03;
                                                        } else {
                                                            local_60 = false;
                                                        }
                                                        bool _e2852 = local_60;
                                                        if (_e2852) {
                                                            local_61 = _e2235_.x < 0.06;
                                                        } else {
                                                            local_61 = false;
                                                        }
                                                        bool _e2859 = local_61;
                                                        if (_e2859) {
                                                            {
                                                                tint = metal::float3(0.69, 0.71, 0.74);
                                                                kind = 43;
                                                            }
                                                        }
                                                        metal::float3 _e2245_ = rgb_1_;
                                                        metal::float3 _e2249_ = rgb_1_;
                                                        uint _e2872 = actorSlot(draw, actorVarying);
                                                        metal::float2 _e2254_ = actors[_e2872].equipment;
                                                        if (_e2245_.x > 0.063) {
                                                            local_62 = _e2249_.x < 0.065;
                                                        } else {
                                                            local_62 = false;
                                                        }
                                                        bool _e2885 = local_62;
                                                        if (_e2885) {
                                                            local_63 = _e2254_.y == 5.0;
                                                        } else {
                                                            local_63 = false;
                                                        }
                                                        bool _e2892 = local_63;
                                                        if (_e2892) {
                                                            {
                                                                tint = metal::float3(0.62, 0.65, 0.69);
                                                                kind = 43;
                                                            }
                                                        }
                                                        metal::float3 _e2264_ = rgb_1_;
                                                        metal::float3 _e2268_ = rgb_1_;
                                                        uint _e2905 = actorSlot(draw, actorVarying);
                                                        metal::float3 _e2273_ = actors[_e2905].accessory;
                                                        if (_e2264_.x > 0.11) {
                                                            local_64 = _e2268_.x < 0.116;
                                                        } else {
                                                            local_64 = false;
                                                        }
                                                        bool _e2918 = local_64;
                                                        if (_e2918) {
                                                            local_65 = _e2273_.y > 0.0;
                                                        } else {
                                                            local_65 = false;
                                                        }
                                                        bool _e2925 = local_65;
                                                        if (_e2925) {
                                                            uint _e2927 = actorSlot(draw, actorVarying);
                                                            metal::float3 _e2278_ = actors[_e2927].accessory;
                                                            if (_e2278_.y == 1.0) {
                                                                local_26_ = metal::float3(0.62, 0.43, 0.24);
                                                            } else {
                                                                local_26_ = metal::float3(0.84, 0.77, 0.6);
                                                            }
                                                            metal::float3 _e2291_ = local_26_;
                                                            tint = _e2291_;
                                                        }
                                                    }
                                                }
                                                float _e2292_ = radius;
                                                if (_e2292_ > 0.327) {
                                                    {
                                                        metal::float3 _e2296_ = pos_2_;
                                                        uint _e2949 = actorSlot(draw, actorVarying);
                                                        metal::float4 _e2299_ = actors[_e2949].bikeSet;
                                                        float _e2305_ = radius;
                                                        pos_2_.x = _e2296_.x * (1.0 + ((_e2299_.z / 0.028) * metal::smoothstep(0.327, 0.333, _e2305_)));
                                                        metal::float3 _e2310_ = pos_2_;
                                                        metal::float3 _e2312_ = pos_2_;
                                                        metal::float3 _e2314_ = pos_2_;
                                                        metal::float2 _e2316_ = axle;
                                                        uint _e2971 = actorSlot(draw, actorVarying);
                                                        metal::float4 _e2318_ = actors[_e2971].bikeSet;
                                                        float _e2322_ = radius;
                                                        float _e2325_ = radius;
                                                        metal::float2 _e2328_ = _e2312_.yz + ((_e2314_.yz - _e2316_) * ((_e2318_.z * metal::smoothstep(0.327, 0.345, _e2322_)) / _e2325_));
                                                        pos_2_.y = _e2328_.x;
                                                        pos_2_.z = _e2328_.y;
                                                    }
                                                }
                                                uint _e2993 = actorSlot(draw, actorVarying);
                                                metal::float2 _e2333_ = actors[_e2993].spin;
                                                uint _e2998 = actorSlot(draw, actorVarying);
                                                metal::float2 _e2335_ = actors[_e2998].spin;
                                                uint _e3003 = actorSlot(draw, actorVarying);
                                                metal::float2 _e2337_ = actors[_e3003].spin;
                                                uint _e3008 = actorSlot(draw, actorVarying);
                                                metal::float2 _e2340_ = actors[_e3008].spin;
                                                rolling = metal::float2x2(metal::float2(_e2333_.x, _e2335_.y), metal::float2(-(_e2337_.y), _e2340_.x));
                                                metal::float3 _e2346_ = pos_2_;
                                                metal::float2 _e2348_ = axle;
                                                metal::float2x2 _e2349_ = rolling;
                                                metal::float3 _e2350_ = pos_2_;
                                                metal::float2 _e2352_ = axle;
                                                metal::float2 _e2355_ = _e2348_ + (_e2349_ * (_e2350_.yz - _e2352_));
                                                pos_2_.y = _e2355_.x;
                                                pos_2_.z = _e2355_.y;
                                                metal::float3 _e2360_ = N;
                                                metal::float2x2 _e2362_ = rolling;
                                                metal::float3 _e2363_ = N;
                                                metal::float2 _e2365_ = _e2362_ * _e2363_.yz;
                                                N.y = _e2365_.x;
                                                N.z = _e2365_.y;
                                                float _e2370_ = radius;
                                                float _e2371_ = radius;
                                                if (_e2371_ < 0.001) {
                                                    local_27_ = 0.0;
                                                } else {
                                                    metal::float3 _e2375_ = p_1_;
                                                    metal::float2 _e2377_ = axle;
                                                    metal::float3 _e2380_ = p_1_;
                                                    metal::float2 _e2382_ = axle;
                                                    local_27_ = metal::atan2(_e2375_.z - _e2377_.y, _e2380_.y - _e2382_.x);
                                                }
                                                float _e2387_ = local_27_;
                                                uv = metal::float2(_e2370_, _e2387_);
                                                metal::float3 _e2389_ = rgb_1_;
                                                if (_e2389_.x < 0.03) {
                                                    {
                                                        kind = 45;
                                                        uint _e3075 = actorSlot(draw, actorVarying);
                                                        metal::float4 _e2395_ = actors[_e3075].bikeSet;
                                                        metal::float3 _e2398_ = pos_2_;
                                                        pos_2_.y = metal::max(-(_e2395_.z), _e2398_.y);
                                                        metal::float3 _e2402_ = pos_2_;
                                                        metal::float3 _e2409_ = pos_2_;
                                                        uint _e3088 = actorSlot(draw, actorVarying);
                                                        metal::float4 _e2411_ = actors[_e3088].bikeSet;
                                                        pos_2_.x = _e2402_.x * (1.0 + (0.12 * (1.0 - metal::smoothstep(0.0, 0.016, _e2409_.y + _e2411_.z))));
                                                    }
                                                }
                                                metal::float3 _e2419_ = st_1_;
                                                if (_e2419_.x > 0.0) {
                                                    {
                                                        uint _e3113 = actorSlot(draw, actorVarying);
                                                        metal::float2 _e2423_ = actors[_e3113].steer;
                                                        uint _e3118 = actorSlot(draw, actorVarying);
                                                        metal::float2 _e2425_ = actors[_e3118].steer;
                                                        uint _e3123 = actorSlot(draw, actorVarying);
                                                        metal::float2 _e2428_ = actors[_e3123].steer;
                                                        uint _e3128 = actorSlot(draw, actorVarying);
                                                        metal::float2 _e2430_ = actors[_e3128].steer;
                                                        steering = metal::float2x2(metal::float2(_e2423_.x, -(_e2425_.y)), metal::float2(_e2428_.y, _e2430_.x));
                                                        metal::float3 _e2436_ = pos_2_;
                                                        metal::float2x2 _e2438_ = steering;
                                                        metal::float3 _e2439_ = pos_2_;
                                                        metal::float3 _e2442_ = st_1_;
                                                        metal::float3 _e2448_ = st_1_;
                                                        metal::float2 _e2451_ = (_e2438_ * (_e2439_.xz - metal::float2(0.0, _e2442_.x))) + metal::float2(0.0, _e2448_.x);
                                                        pos_2_.x = _e2451_.x;
                                                        pos_2_.z = _e2451_.y;
                                                        metal::float3 _e2456_ = N;
                                                        metal::float2x2 _e2458_ = steering;
                                                        metal::float3 _e2459_ = N;
                                                        metal::float2 _e2461_ = _e2458_ * _e2459_.xz;
                                                        N.x = _e2461_.x;
                                                        N.z = _e2461_.y;
                                                    }
                                                }
                                            }
                                        } else {
                                            int _e2466_ = part;
                                            int _e2469_ = part;
                                            int _e2473_ = part;
                                            if (!((_e2466_ == 36))) {
                                                local_66 = _e2469_ == 37;
                                            } else {
                                                local_66 = true;
                                            }
                                            bool _e3185 = local_66;
                                            if (!(_e3185)) {
                                                local_67 = _e2473_ == 38;
                                            } else {
                                                local_67 = true;
                                            }
                                            bool _e3192 = local_67;
                                            if (_e3192) {
                                                {
                                                    int _e2477_ = part;
                                                    if (_e2477_ == 37) {
                                                        {
                                                            kind = 43;
                                                            metal::float3 _e2481_ = p_1_;
                                                            k = naga_f2i32(metal::clamp(metal::floor(((_e2481_.x - 0.025) / 0.0033) + 0.5), 0.0, 11.0));
                                                            uint _e3213 = actorSlot(draw, actorVarying);
                                                            metal::float2 _e2495_ = actors[_e3213].freehub;
                                                            uint _e3218 = actorSlot(draw, actorVarying);
                                                            metal::float2 _e2497_ = actors[_e3218].freehub;
                                                            uint _e3223 = actorSlot(draw, actorVarying);
                                                            metal::float2 _e2499_ = actors[_e3223].freehub;
                                                            uint _e3228 = actorSlot(draw, actorVarying);
                                                            metal::float2 _e2502_ = actors[_e3228].freehub;
                                                            cassette = metal::float2x2(metal::float2(_e2495_.x, _e2497_.y), metal::float2(-(_e2499_.y), _e2502_.x));
                                                            metal::float3 _e2508_ = pos_2_;
                                                            metal::float2x2 _e2510_ = cassette;
                                                            metal::float3 _e2511_ = pos_2_;
                                                            int _e2519_ = k;
                                                            int _e2522_ = k;
                                                            uint _e3246 = actorSlot(draw, actorVarying);
                                                            float _e2527_ = actors[_e3246].cogs.inner[naga_div(_e2522_, 4)][naga_mod(_e2519_, 4)];
                                                            int _e2530_ = k;
                                                            metal::float2 _e2540_ = ((_e2510_ * (_e2511_.yz - metal::float2(0.342, -0.428))) * (_e2527_ / (34.0 - (2.0 * static_cast<float>(_e2530_))))) + metal::float2(0.342, -0.428);
                                                            pos_2_.y = _e2540_.x;
                                                            pos_2_.z = _e2540_.y;
                                                            metal::float3 _e2545_ = N;
                                                            metal::float2x2 _e2547_ = cassette;
                                                            metal::float3 _e2548_ = N;
                                                            metal::float2 _e2550_ = _e2547_ * _e2548_.yz;
                                                            N.y = _e2550_.x;
                                                            N.z = _e2550_.y;
                                                        }
                                                    } else {
                                                        int _e2555_ = part;
                                                        if (_e2555_ == 36) {
                                                            {
                                                                kind = 36;
                                                                metal::float3 _e2559_ = st_1_;
                                                                k_1_ = naga_mod(naga_f2i32(_e2559_.x), 4);
                                                                int _e2566_ = k_1_;
                                                                uint _e3304 = actorSlot(draw, actorVarying);
                                                                metal::float4 _e2569_ = actors[_e3304].chain.inner[as_type<int>(as_type<uint>(4) + as_type<uint>(_e2566_))];
                                                                arc = _e2569_;
                                                                metal::float4 _e2571_ = arc;
                                                                metal::float4 _e2573_ = arc;
                                                                metal::float3 _e2575_ = st_1_;
                                                                angle = _e2571_.x + (_e2573_.y * _e2575_.y);
                                                                float _e2580_ = angle;
                                                                float _e2582_ = angle;
                                                                normal = metal::float2(metal::cos(_e2580_), metal::sin(_e2582_));
                                                                int _e2586_ = k_1_;
                                                                uint _e3327 = actorSlot(draw, actorVarying);
                                                                metal::float4 _e2588_ = actors[_e3327].chain.inner[_e2586_];
                                                                metal::float3 _e2590_ = p_1_;
                                                                metal::float2 _e2592_ = normal;
                                                                int _e2593_ = k_1_;
                                                                uint _e3337 = actorSlot(draw, actorVarying);
                                                                metal::float4 _e2595_ = actors[_e3337].chain.inner[_e2593_];
                                                                metal::float3 _e2597_ = p_1_;
                                                                metal::float2 _e2600_ = _e2592_ * (_e2595_.w + _e2597_.y);
                                                                pos_2_ = _e2588_.xyz + metal::float3(_e2590_.x, _e2600_.x, _e2600_.y);
                                                                metal::float3 _e2605_ = n_1_;
                                                                metal::float3 _e2607_ = n_1_;
                                                                metal::float2 _e2609_ = normal;
                                                                metal::float2 _e2610_ = _e2607_.y * _e2609_;
                                                                N = metal::float3(_e2605_.x, _e2610_.x, _e2610_.y);
                                                                metal::float4 _e2614_ = arc;
                                                                metal::float4 _e2616_ = arc;
                                                                metal::float3 _e2618_ = st_1_;
                                                                int _e2621_ = k_1_;
                                                                uint _e3372 = actorSlot(draw, actorVarying);
                                                                metal::float4 _e2623_ = actors[_e3372].chain.inner[_e2621_];
                                                                run = _e2614_.z + ((_e2616_.y * _e2618_.y) * _e2623_.w);
                                                                metal::float3 _e2628_ = st_1_;
                                                                if (_e2628_.x == 4.0) {
                                                                    uint _e3390 = actorSlot(draw, actorVarying);
                                                                    metal::float4 _e2634_ = actors[_e3390].chain.inner[7];
                                                                    uint _e3396 = actorSlot(draw, actorVarying);
                                                                    metal::float4 _e2638_ = actors[_e3396].chain.inner[7];
                                                                    uint _e3402 = actorSlot(draw, actorVarying);
                                                                    metal::float4 _e2642_ = actors[_e3402].chain.inner[3];
                                                                    uint _e3408 = actorSlot(draw, actorVarying);
                                                                    metal::float4 _e2648_ = actors[_e3408].chain.inner[7];
                                                                    run = (_e2634_.z + (_e2638_.y * _e2642_.w)) + _e2648_.w;
                                                                }
                                                                float _e2652_ = run;
                                                                uint _e3422 = actorSlot(draw, actorVarying);
                                                                metal::float3 _e2655_ = actors[_e3422].drive;
                                                                uv.x = (_e2652_ / 0.0127) - _e2655_.z;
                                                            }
                                                        } else {
                                                            {
                                                                uint _e3433 = actorSlot(draw, actorVarying);
                                                                metal::float4 _e2660_ = actors[_e3433].chain.inner[1];
                                                                uint _e3439 = actorSlot(draw, actorVarying);
                                                                metal::float4 _e2664_ = actors[_e3439].chain.inner[2];
                                                                axis_1_ = _e2660_.yz - _e2664_.yz;
                                                                metal::float2 _e2668_ = axis_1_;
                                                                metal::float2 _e2674_ = axis_1_;
                                                                rot = metal::float2(metal::dot(_e2668_, metal::float2(-0.065, 0.066)), metal::dot(_e2674_, metal::float2(-0.066, -0.065))) / metal::float2(0.008581);
                                                                metal::float2 _e2686_ = rot;
                                                                metal::float2 _e2688_ = rot;
                                                                metal::float2 _e2690_ = rot;
                                                                metal::float2 _e2693_ = rot;
                                                                swing = metal::float2x2(metal::float2(_e2686_.x, _e2688_.y), metal::float2(-(_e2690_.y), _e2693_.x));
                                                                metal::float3 _e2702_ = p_1_;
                                                                weight = 1.0 - metal::smoothstep(0.041, 0.056, _e2702_.x);
                                                                metal::float3 _e2708_ = pos_2_;
                                                                uint _e3483 = actorSlot(draw, actorVarying);
                                                                metal::float4 _e2712_ = actors[_e3483].chain.inner[2];
                                                                float _e2716_ = weight;
                                                                pos_2_.x = _e2708_.x + ((_e2712_.x - 0.025) * _e2716_);
                                                                metal::float3 _e2719_ = pos_2_;
                                                                metal::float3 _e2721_ = p_1_;
                                                                uint _e3500 = actorSlot(draw, actorVarying);
                                                                metal::float4 _e2725_ = actors[_e3500].chain.inner[2];
                                                                metal::float2x2 _e2727_ = swing;
                                                                metal::float3 _e2728_ = p_1_;
                                                                float _e2737_ = weight;
                                                                metal::float2 _e2739_ = metal::mix(_e2721_.yz, _e2725_.yz + (_e2727_ * (_e2728_.yz - metal::float2(0.257, -0.465))), metal::float2(_e2737_));
                                                                pos_2_.y = _e2739_.x;
                                                                pos_2_.z = _e2739_.y;
                                                                metal::float3 _e2744_ = N;
                                                                metal::float3 _e2746_ = N;
                                                                metal::float2x2 _e2748_ = swing;
                                                                metal::float3 _e2749_ = N;
                                                                float _e2752_ = weight;
                                                                metal::float2 _e2754_ = metal::mix(_e2746_.yz, _e2748_ * _e2749_.yz, metal::float2(_e2752_));
                                                                N.y = _e2754_.x;
                                                                N.z = _e2754_.y;
                                                            }
                                                        }
                                                    }
                                                }
                                            } else {
                                                int _e2759_ = part;
                                                if (_e2759_ == 39) {
                                                    {
                                                        uint _e3547 = actorSlot(draw, actorVarying);
                                                        metal::float4x4 _e2764_ = actors[_e3547].bones.inner[14];
                                                        metal::float3 _e2765_ = p_1_;
                                                        pos_2_ = (_e2764_ * metal::float4(_e2765_.x, _e2765_.y, _e2765_.z, 1.0)).xyz;
                                                        uint _e3562 = actorSlot(draw, actorVarying);
                                                        metal::float4x4 _e2775_ = actors[_e3562].bones.inner[14];
                                                        metal::float3 _e2785_ = N;
                                                        N = metal::float3x3(_e2775_[0].xyz, _e2775_[1].xyz, _e2775_[2].xyz) * _e2785_;
                                                    }
                                                } else {
                                                    int _e2787_ = part;
                                                    int _e2790_ = part;
                                                    if (!((_e2787_ == 50))) {
                                                        local_68 = _e2790_ == 58;
                                                    } else {
                                                        local_68 = true;
                                                    }
                                                    bool _e3588 = local_68;
                                                    if (_e3588) {
                                                        {
                                                            int _e2794_ = part;
                                                            if (_e2794_ == 58) {
                                                                {
                                                                    kind = 58;
                                                                    metal::float3 _e2798_ = p_1_;
                                                                    uv = _e2798_.xz;
                                                                }
                                                            }
                                                            metal::float3 _e2801_ = pos_2_;
                                                            uint _e3600 = actorSlot(draw, actorVarying);
                                                            metal::float4 _e2804_ = actors[_e3600].bikeSet;
                                                            uint _e3605 = actorSlot(draw, actorVarying);
                                                            metal::float4 _e2807_ = actors[_e3605].cockpit;
                                                            metal::float3 _e2811_ = p_1_;
                                                            pos_2_.y = _e2801_.y + metal::mix(0.006 * _e2804_.w, _e2807_.x, metal::smoothstep(0.78, 0.894, _e2811_.y));
                                                        }
                                                    } else {
                                                        int _e2816_ = part;
                                                        int _e2819_ = part;
                                                        int _e2823_ = part;
                                                        int _e2827_ = part;
                                                        int _e2831_ = part;
                                                        if (!((_e2816_ == 51))) {
                                                            local_69 = _e2819_ == 52;
                                                        } else {
                                                            local_69 = true;
                                                        }
                                                        bool _e3636 = local_69;
                                                        if (!(_e3636)) {
                                                            local_70 = _e2823_ == 56;
                                                        } else {
                                                            local_70 = true;
                                                        }
                                                        bool _e3643 = local_70;
                                                        if (!(_e3643)) {
                                                            local_71 = _e2827_ == 57;
                                                        } else {
                                                            local_71 = true;
                                                        }
                                                        bool _e3650 = local_71;
                                                        if (!(_e3650)) {
                                                            local_72 = _e2831_ == 59;
                                                        } else {
                                                            local_72 = true;
                                                        }
                                                        bool _e3657 = local_72;
                                                        if (_e3657) {
                                                            {
                                                                int _e2835_ = part;
                                                                uint _e3660 = actorSlot(draw, actorVarying);
                                                                metal::float2 _e2838_ = actors[_e3660].equipment;
                                                                if (_e2835_ == 52) {
                                                                    local_73 = _e2838_.x != 3.0;
                                                                } else {
                                                                    local_73 = false;
                                                                }
                                                                bool _e3672 = local_73;
                                                                if (_e3672) {
                                                                    {
                                                                        gl_Position = metal::float4(0.0, 0.0, 2.0, 1.0);
                                                                        return;
                                                                    }
                                                                }
                                                                int _e2848_ = part;
                                                                int _e2851_ = part;
                                                                if (_e2848_ != 52) {
                                                                    local_74 = _e2851_ != 59;
                                                                } else {
                                                                    local_74 = false;
                                                                }
                                                                bool _e3688 = local_74;
                                                                if (_e3688) {
                                                                    metal::float3 _e2856_ = pos_2_;
                                                                    uint _e3691 = actorSlot(draw, actorVarying);
                                                                    metal::float4 _e2858_ = actors[_e3691].cockpit;
                                                                    pos_2_.x = _e2856_.x * _e2858_.z;
                                                                }
                                                                int _e2861_ = part;
                                                                metal::float3 _e2864_ = st_1_;
                                                                if (_e2861_ == 51) {
                                                                    local_75 = _e2864_.x < 0.0;
                                                                } else {
                                                                    local_75 = false;
                                                                }
                                                                bool _e3710 = local_75;
                                                                if (_e3710) {
                                                                    {
                                                                        uint _e3712 = actorSlot(draw, actorVarying);
                                                                        metal::float2 _e2870_ = actors[_e3712].brakes;
                                                                        angle_1_ = 0.17 * _e2870_.x;
                                                                        float _e2874_ = angle_1_;
                                                                        float _e2876_ = angle_1_;
                                                                        float _e2878_ = angle_1_;
                                                                        float _e2881_ = angle_1_;
                                                                        squeeze = metal::float2x2(metal::float2(metal::cos(_e2874_), metal::sin(_e2876_)), metal::float2(-(metal::sin(_e2878_)), metal::cos(_e2881_)));
                                                                        metal::float3 _e2887_ = pos_2_;
                                                                        metal::float2x2 _e2889_ = squeeze;
                                                                        metal::float3 _e2890_ = p_1_;
                                                                        metal::float2 _e2900_ = (_e2889_ * (_e2890_.yz - metal::float2(0.884, 0.647))) + metal::float2(0.884, 0.647);
                                                                        pos_2_.y = _e2900_.x;
                                                                        pos_2_.z = _e2900_.y;
                                                                        metal::float3 _e2905_ = N;
                                                                        metal::float2x2 _e2907_ = squeeze;
                                                                        metal::float3 _e2908_ = N;
                                                                        metal::float2 _e2910_ = _e2907_ * _e2908_.yz;
                                                                        N.y = _e2910_.x;
                                                                        N.z = _e2910_.y;
                                                                    }
                                                                }
                                                                int _e2915_ = part;
                                                                int _e2918_ = part;
                                                                if (!((_e2915_ == 56))) {
                                                                    local_76 = _e2918_ == 57;
                                                                } else {
                                                                    local_76 = true;
                                                                }
                                                                bool _e3772 = local_76;
                                                                if (_e3772) {
                                                                    {
                                                                        int _e2922_ = part;
                                                                        kind = _e2922_;
                                                                        int _e2923_ = part;
                                                                        metal::float3 _e2926_ = rgb_1_;
                                                                        if (_e2923_ == 56) {
                                                                            local_77 = _e2926_.x > 0.1;
                                                                        } else {
                                                                            local_77 = false;
                                                                        }
                                                                        bool _e3786 = local_77;
                                                                        if (_e3786) {
                                                                            uint _e3788 = actorSlot(draw, actorVarying);
                                                                            metal::float3 _e2931_ = actors[_e3788].accessory;
                                                                            if (_e2931_.z == 1.0) {
                                                                                local_29_ = metal::float3(0.86, 0.85, 0.82);
                                                                            } else {
                                                                                uint _e3800 = actorSlot(draw, actorVarying);
                                                                                metal::float3 _e2939_ = actors[_e3800].accessory;
                                                                                if (_e2939_.z == 2.0) {
                                                                                    uint _e3808 = actorSlot(draw, actorVarying);
                                                                                    metal::float3 _e2943_ = actors[_e3808].paint;
                                                                                    local_28_ = _e2943_;
                                                                                } else {
                                                                                    metal::float3 _e2944_ = tint;
                                                                                    local_28_ = _e2944_;
                                                                                }
                                                                                metal::float3 _e2946_ = local_28_;
                                                                                local_29_ = _e2946_;
                                                                            }
                                                                            metal::float3 _e2948_ = local_29_;
                                                                            tint = _e2948_;
                                                                        }
                                                                        int _e2950_ = part;
                                                                        if (_e2950_ == 57) {
                                                                            metal::float3 _e2953_ = p_1_;
                                                                            metal::float3 _e2957_ = p_1_;
                                                                            local_30_ = (_e2953_.z * 246.0) + (_e2957_.y * 102.0);
                                                                        } else {
                                                                            metal::float3 _e2962_ = st_1_;
                                                                            local_30_ = _e2962_.x;
                                                                        }
                                                                        float _e2965_ = local_30_;
                                                                        uv.x = _e2965_;
                                                                    }
                                                                }
                                                                int _e2966_ = part;
                                                                if (_e2966_ == 59) {
                                                                    {
                                                                        metal::float3 _e2970_ = pos_2_;
                                                                        uint _e3842 = actorSlot(draw, actorVarying);
                                                                        metal::float4 _e2973_ = actors[_e3842].bikeSet;
                                                                        uint _e3847 = actorSlot(draw, actorVarying);
                                                                        metal::float4 _e2976_ = actors[_e3847].cockpit;
                                                                        metal::float3 _e2978_ = p_1_;
                                                                        pos_2_.y = _e2970_.y + metal::mix(0.006 * _e2973_.w, _e2976_.w, metal::clamp((_e2978_.y - 0.815) / 0.046, 0.0, 1.0));
                                                                        metal::float3 _e2990_ = pos_2_;
                                                                        uint _e3871 = actorSlot(draw, actorVarying);
                                                                        metal::float4 _e2993_ = actors[_e3871].bikeSet;
                                                                        pos_2_.z = _e2990_.z + (0.003 * _e2993_.w);
                                                                    }
                                                                } else {
                                                                    {
                                                                        metal::float3 _e2998_ = pos_2_;
                                                                        uint _e3883 = actorSlot(draw, actorVarying);
                                                                        metal::float4 _e3001_ = actors[_e3883].bikeSet;
                                                                        uint _e3888 = actorSlot(draw, actorVarying);
                                                                        metal::float4 _e3004_ = actors[_e3888].cockpit;
                                                                        metal::float3 _e3008_ = p_1_;
                                                                        pos_2_.z = _e2998_.z + metal::mix(0.003 * _e3001_.w, _e3004_.y, metal::smoothstep(0.416, 0.493, _e3008_.z));
                                                                        metal::float3 _e3014_ = pos_2_;
                                                                        uint _e3908 = actorSlot(draw, actorVarying);
                                                                        metal::float4 _e3016_ = actors[_e3908].cockpit;
                                                                        metal::float3 _e3020_ = p_1_;
                                                                        metal::float3 _e3025_ = p_1_;
                                                                        pos_2_.y = _e3014_.y + (_e3016_.w * metal::max(metal::smoothstep(0.43, 0.49, _e3020_.z), metal::smoothstep(0.79, 0.86, _e3025_.y)));
                                                                    }
                                                                }
                                                                uint _e3931 = actorSlot(draw, actorVarying);
                                                                metal::float2 _e3031_ = actors[_e3931].steer;
                                                                uint _e3936 = actorSlot(draw, actorVarying);
                                                                metal::float2 _e3033_ = actors[_e3936].steer;
                                                                uint _e3941 = actorSlot(draw, actorVarying);
                                                                metal::float2 _e3036_ = actors[_e3941].steer;
                                                                uint _e3946 = actorSlot(draw, actorVarying);
                                                                metal::float2 _e3038_ = actors[_e3946].steer;
                                                                steering_1_ = metal::float2x2(metal::float2(_e3031_.x, -(_e3033_.y)), metal::float2(_e3036_.y, _e3038_.x));
                                                                metal::float3 _e3044_ = pos_2_;
                                                                metal::float2x2 _e3046_ = steering_1_;
                                                                metal::float3 _e3047_ = pos_2_;
                                                                metal::float2 _e3057_ = (_e3046_ * (_e3047_.xz - metal::float2(0.0, 0.42))) + metal::float2(0.0, 0.42);
                                                                pos_2_.x = _e3057_.x;
                                                                pos_2_.z = _e3057_.y;
                                                                metal::float3 _e3062_ = N;
                                                                metal::float2x2 _e3064_ = steering_1_;
                                                                metal::float3 _e3065_ = N;
                                                                metal::float2 _e3067_ = _e3064_ * _e3065_.xz;
                                                                N.x = _e3067_.x;
                                                                N.z = _e3067_.y;
                                                            }
                                                        } else {
                                                            int _e3072_ = part;
                                                            int _e3075_ = part;
                                                            if (!((_e3072_ == 53))) {
                                                                local_78 = _e3075_ == 54;
                                                            } else {
                                                                local_78 = true;
                                                            }
                                                            bool _e3998 = local_78;
                                                            if (_e3998) {
                                                                {
                                                                    int _e3079_ = part;
                                                                    if (_e3079_ == 54) {
                                                                        {
                                                                            int _e3082_ = global.castShadow;
                                                                            if (_e3082_ == 1) {
                                                                                {
                                                                                    gl_Position = metal::float4(0.0, 0.0, 2.0, 1.0);
                                                                                    return;
                                                                                }
                                                                            }
                                                                            kind = 46;
                                                                            uv.y = 1.0;
                                                                            uint _e4019 = actorSlot(draw, actorVarying);
                                                                            metal::float3 _e3093_ = actors[_e4019].paint;
                                                                            uint _e4024 = actorSlot(draw, actorVarying);
                                                                            metal::float3 _e3097_ = actors[_e4024].paint;
                                                                            uint _e4029 = actorSlot(draw, actorVarying);
                                                                            metal::float3 _e3102_ = actors[_e4029].paint;
                                                                            if (_e3093_.y > 0.7) {
                                                                                local_79 = _e3097_.z > 0.62;
                                                                            } else {
                                                                                local_79 = false;
                                                                            }
                                                                            bool _e4042 = local_79;
                                                                            if (_e4042) {
                                                                                local_80 = _e3102_.x < 0.51;
                                                                            } else {
                                                                                local_80 = false;
                                                                            }
                                                                            bool _e4049 = local_80;
                                                                            if (_e4049) {
                                                                                local_32_ = metal::float3(1.0, 0.073, 0.52);
                                                                            } else {
                                                                                uint _e4055 = actorSlot(draw, actorVarying);
                                                                                metal::float3 _e3111_ = actors[_e4055].paint;
                                                                                if (metal::dot(_e3111_, metal::float3(0.25, 0.65, 0.1)) > 0.68) {
                                                                                    local_31_ = metal::float3(0.035, 0.064, 0.097);
                                                                                } else {
                                                                                    local_31_ = metal::float3(0.97, 0.99, 1.0);
                                                                                }
                                                                                metal::float3 _e3128_ = local_31_;
                                                                                local_32_ = _e3128_;
                                                                            }
                                                                            metal::float3 _e3130_ = local_32_;
                                                                            tint = _e3130_;
                                                                            uint _e4078 = actorSlot(draw, actorVarying);
                                                                            metal::float3 _e3131_ = actors[_e4078].accessory;
                                                                            if (_e3131_.x == 1.0) {
                                                                                uint _e4086 = actorSlot(draw, actorVarying);
                                                                                metal::float3 _e3135_ = actors[_e4086].paint;
                                                                                tint = (_e3135_ * 0.62) + metal::float3(0.055, 0.058, 0.066);
                                                                            }
                                                                            uint _e4099 = actorSlot(draw, actorVarying);
                                                                            metal::float3 _e3143_ = actors[_e4099].accessory;
                                                                            if (_e3143_.x == 2.0) {
                                                                                tint = metal::float3(0.86, 0.64, 0.27);
                                                                            }
                                                                        }
                                                                    }
                                                                    uint _e4112 = actorSlot(draw, actorVarying);
                                                                    metal::float2 _e3151_ = actors[_e4112].equipment;
                                                                    if (_e3151_.x == 3.0) {
                                                                        local_36_ = 1.51;
                                                                    } else {
                                                                        uint _e4121 = actorSlot(draw, actorVarying);
                                                                        metal::float2 _e3156_ = actors[_e4121].equipment;
                                                                        if (_e3156_.x == 1.0) {
                                                                            local_35_ = 1.35;
                                                                        } else {
                                                                            uint _e4130 = actorSlot(draw, actorVarying);
                                                                            metal::float2 _e3161_ = actors[_e4130].equipment;
                                                                            if (_e3161_.x == 2.0) {
                                                                                local_34_ = 0.72;
                                                                            } else {
                                                                                uint _e4139 = actorSlot(draw, actorVarying);
                                                                                metal::float2 _e3166_ = actors[_e4139].equipment;
                                                                                if (_e3166_.x == 6.0) {
                                                                                    local_33_ = 1.12;
                                                                                } else {
                                                                                    local_33_ = 1.0;
                                                                                }
                                                                                float _e3173_ = local_33_;
                                                                                local_34_ = _e3173_;
                                                                            }
                                                                            float _e3175_ = local_34_;
                                                                            local_35_ = _e3175_;
                                                                        }
                                                                        float _e3177_ = local_35_;
                                                                        local_36_ = _e3177_;
                                                                    }
                                                                    float _e3179_ = local_36_;
                                                                    profile = _e3179_;
                                                                    metal::float3 _e3181_ = pos_2_;
                                                                    metal::float3 _e3183_ = st_1_;
                                                                    float _e3185_ = profile;
                                                                    metal::float3 _e3186_ = p_1_;
                                                                    metal::float3 _e3188_ = st_1_;
                                                                    metal::float2 _e3192_ = _e3183_.xy + (_e3185_ * (_e3186_.yz - _e3188_.xy));
                                                                    pos_2_.y = _e3192_.x;
                                                                    pos_2_.z = _e3192_.y;
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    int _e3197_ = part;
                                    int _e3200_ = part;
                                    int _e3204_ = part;
                                    metal::float3 _e3207_ = p_1_;
                                    if (!((_e3197_ == 53))) {
                                        local_81 = _e3200_ == 54;
                                    } else {
                                        local_81 = true;
                                    }
                                    bool _e4183 = local_81;
                                    if (!(_e4183)) {
                                        if (_e3204_ == 0) {
                                            local_83 = _e3207_.z < -0.11;
                                        } else {
                                            local_83 = false;
                                        }
                                        bool _e4195 = local_83;
                                        local_82 = _e4195;
                                    } else {
                                        local_82 = true;
                                    }
                                    bool _e4197 = local_82;
                                    if (_e4197) {
                                        {
                                            metal::float3 _e3216_ = p_1_;
                                            head = metal::smoothstep(0.1, 0.37, _e3216_.z);
                                            metal::float3 _e3220_ = p_1_;
                                            metal::float3 _e3223_ = p_1_;
                                            deck = _e3220_.y - (0.354 * (_e3223_.z - 0.449));
                                            metal::float3 _e3232_ = p_1_;
                                            float _e3237_ = deck;
                                            float _e3239_ = head;
                                            stack = metal::mix(metal::smoothstep(0.51, 0.767, _e3232_.y), metal::smoothstep(0.708, 0.794, _e3237_), _e3239_);
                                            metal::float3 _e3242_ = pos_2_;
                                            metal::float3 _e3244_ = pos_2_;
                                            uint _e4230 = actorSlot(draw, actorVarying);
                                            metal::float4 _e3246_ = actors[_e4230].bikeSet;
                                            float _e3248_ = stack;
                                            float _e3252_ = head;
                                            metal::float2 _e3256_ = _e3244_.yz + ((_e3246_.w * _e3248_) * metal::float2(0.006, 0.003 * _e3252_));
                                            pos_2_.y = _e3256_.x;
                                            pos_2_.z = _e3256_.y;
                                        }
                                    }
                                    int _e3261_ = part;
                                    int _e3264_ = part;
                                    uint _e4252 = actorSlot(draw, actorVarying);
                                    metal::float4 _e3268_ = actors[_e4252].bikeSet;
                                    if (!((_e3261_ == 53))) {
                                        local_84 = _e3264_ == 60;
                                    } else {
                                        local_84 = true;
                                    }
                                    bool _e4264 = local_84;
                                    if (_e4264) {
                                        local_85 = _e3268_.z > 0.0;
                                    } else {
                                        local_85 = false;
                                    }
                                    bool _e4271 = local_85;
                                    if (_e4271) {
                                        {
                                            metal::float3 _e3273_ = pos_2_;
                                            metal::float3 _e3276_ = pos_2_;
                                            if (_e3276_.z > 0.0) {
                                                local_37_ = 0.582;
                                            } else {
                                                local_37_ = -0.428;
                                            }
                                            float _e3284_ = local_37_;
                                            radial = _e3273_.yz - metal::float2(0.342, _e3284_);
                                            metal::float2 _e3288_ = radial;
                                            radius_1_ = metal::length(_e3288_);
                                            float _e3293_ = radius_1_;
                                            float _e3298_ = radius_1_;
                                            arch = metal::smoothstep(0.26, 0.326, _e3293_) * (1.0 - metal::smoothstep(0.351, 0.416, _e3298_));
                                            metal::float3 _e3304_ = pos_2_;
                                            metal::float3 _e3306_ = pos_2_;
                                            float _e3314_ = arch;
                                            uint _e4301 = actorSlot(draw, actorVarying);
                                            metal::float4 _e3316_ = actors[_e4301].bikeSet;
                                            pos_2_.x = _e3304_.x + (((metal::clamp(_e3306_.x / 0.015, -1.0, 1.0) * _e3314_) * _e3316_.z) * 0.5);
                                            metal::float3 _e3322_ = pos_2_;
                                            metal::float3 _e3324_ = pos_2_;
                                            metal::float2 _e3326_ = radial;
                                            float _e3327_ = arch;
                                            uint _e4324 = actorSlot(draw, actorVarying);
                                            metal::float4 _e3328_ = actors[_e4324].bikeSet;
                                            float _e3332_ = radius_1_;
                                            metal::float2 _e3336_ = _e3324_.yz + (_e3326_ * ((_e3327_ * _e3328_.z) / metal::max(0.001, _e3332_)));
                                            pos_2_.y = _e3336_.x;
                                            pos_2_.z = _e3336_.y;
                                        }
                                    }
                                }
                            } else {
                                kind = 8;
                            }
                        }
                        int _e3342_ = int(modelActor);
                        int _e3345_ = int(modelActor);
                        if (!((_e3342_ == 1))) {
                            local_86 = _e3345_ == 2;
                        } else {
                            local_86 = true;
                        }
                        bool _e4357 = local_86;
                        if (_e4357) {
                            metal::float3 _e3350_ = pos_2_;
                            uint _e4360 = actorSlot(draw, actorVarying);
                            metal::float4 _e3352_ = actors[_e4360].bikeSet;
                            pos_2_.y = _e3350_.y + _e3352_.z;
                        }
                        int _e3355_ = int(modelActor);
                        int _e3358_ = int(modelActor);
                        metal::float3 _e3361_ = st_1_;
                        metal::float3 _e3369_ = st_1_;
                        if (!((_e3355_ == 2))) {
                            if (_e3358_ == 1) {
                                local_88 = naga_f2i32(_e3361_.z + 0.5) != 8;
                            } else {
                                local_88 = false;
                            }
                            bool _e4394 = local_88;
                            if (_e4394) {
                                local_89 = naga_f2i32(_e3369_.z + 0.5) != 55;
                            } else {
                                local_89 = false;
                            }
                            bool _e4404 = local_89;
                            local_87 = _e4404;
                        } else {
                            local_87 = true;
                        }
                        bool _e4406 = local_87;
                        if (_e4406) {
                            {
                                uint _e4408 = actorSlot(draw, actorVarying);
                                metal::float2 _e3378_ = actors[_e4408].chassis;
                                uint _e4413 = actorSlot(draw, actorVarying);
                                metal::float2 _e3380_ = actors[_e4413].chassis;
                                metal::float3 _e3385_ = pos_2_;
                                flex = metal::mix(_e3378_.x, _e3380_.y, metal::smoothstep(-0.428, 0.582, _e3385_.z));
                                metal::float3 _e3391_ = pos_2_;
                                float _e3393_ = flex;
                                metal::float3 _e3396_ = pos_2_;
                                int _e3400_ = int(modelActor);
                                if (_e3400_ == 2) {
                                    metal::float3 _e3407_ = pos_2_;
                                    local_38_ = 1.0 - (0.52 * metal::smoothstep(1.0, 1.4, _e3407_.y));
                                } else {
                                    local_38_ = 1.0;
                                }
                                float _e3414_ = local_38_;
                                pos_2_.y = _e3391_.y + ((_e3393_ * metal::smoothstep(0.34, 0.83, _e3396_.y)) * _e3414_);
                            }
                        }
                        metal::float3 _e3417_ = pos_2_;
                        localPos = _e3417_;
                        uint _e4456 = actorSlot(draw, actorVarying);
                        metal::float3 _e3418_ = actors[_e4456].origin;
                        uint _e4461 = actorSlot(draw, actorVarying);
                        metal::float3x3 _e3419_ = actors[_e4461].basis;
                        metal::float3 _e3420_ = pos_2_;
                        point = _e3418_ + (_e3419_ * _e3420_);
                        uint _e4470 = actorSlot(draw, actorVarying);
                        metal::float3x3 _e3423_ = actors[_e4470].basis;
                        metal::float3 _e3424_ = N;
                        N = _e3423_ * _e3424_;
                        int _e3426_ = global.castShadow;
                        if (_e3426_ == 1) {
                            {
                                metal::float3 _e3429_ = global.light;
                                metal::float3 _e3433_ = global.light;
                                metal::float3 _e3437_ = global.light;
                                ray_1_ = metal::float3(-(_e3429_.x), -(metal::max(0.222, _e3433_.y)), -(_e3437_.z));
                                metal::float3 _e3442_ = point;
                                metal::float3 _e3443_ = ray_1_;
                                uint _e4505 = actorSlot(draw, actorVarying);
                                metal::float3 _e3444_ = actors[_e4505].origin;
                                metal::float3 _e3445_ = point;
                                uint _e4512 = actorSlot(draw, actorVarying);
                                metal::float3 _e3447_ = actors[_e4512].roadNormal;
                                metal::float3 _e3453_ = ray_1_;
                                uint _e4518 = actorSlot(draw, actorVarying);
                                metal::float3 _e3454_ = actors[_e4518].roadNormal;
                                point = _e3442_ + (_e3443_ * ((metal::dot(_e3444_ - _e3445_, _e3447_) + 0.009) / metal::min(-0.11, metal::dot(_e3453_, _e3454_))));
                                kind = 7;
                                uv = metal::float2(0.0);
                                tint = metal::float3(0.57);
                            }
                        }
                    }
                }
            }
        }
    }
    int _e3465_ = kind;
    if (_e3465_ == 1) {
        {
            metal::float3 _e3468_ = global.eye;
            metal::float3 _e3469_ = global.forward;
            metal::float3 _e3471_ = global.right;
            metal::float3 _e3472_ = p_1_;
            metal::float2 _e3475_ = global.lens;
            metal::float3 _e3480_ = global.up;
            metal::float3 _e3481_ = p_1_;
            metal::float2 _e3484_ = global.lens;
            point = ((_e3468_ + _e3469_) + ((_e3471_ * _e3472_.x) / metal::float3(_e3475_.x))) + ((_e3480_ * _e3481_.y) / metal::float3(_e3484_.y));
            metal::float3 _e3489_ = p_1_;
            metal::float2 _e3490_ = _e3489_.xy;
            gl_Position = metal::float4(_e3490_.x, _e3490_.y, 1.0, 1.0);
            return;
        }
    }
    int _e3496_ = kind;
    int _e3499_ = kind;
    if (!((_e3496_ == 6))) {
        local_90 = _e3499_ == 9;
    } else {
        local_90 = true;
    }
    bool _e4602 = local_90;
    if (_e4602) {
        {
            float _e3504_ = global.time;
            metal::float3 _e3507_ = p_1_;
            metal::float3 _e3512_ = p_1_;
            ripple_1_ = metal::sin(((3.0 * _e3504_) + (0.7 * _e3507_.x)) + (0.33 * _e3512_.z));
            int _e3518_ = kind;
            if (_e3518_ == 6) {
                {
                    metal::float3 _e3523_ = p_1_;
                    metal::float2 _e3525_ = global.downwind;
                    float _e4634 = gust(_e3523_.xz + (_e3525_ * 1.3), global);
                    float _e3533_ = ripple_1_;
                    pressure = (0.235 + (0.14 * _e4634)) + (0.033 * _e3533_);
                    metal::float3 _e3537_ = point;
                    metal::float3 _e3539_ = point;
                    metal::float3 _e3541_ = global.right;
                    metal::float3 _e3544_ = n_1_;
                    metal::float2 _e3547_ = global.downwind;
                    float _e3548_ = pressure;
                    metal::float4 _e3550_ = global.weather;
                    metal::float3 _e3553_ = n_1_;
                    metal::float2 _e3557_ = _e3539_.xz + ((metal::normalize(_e3541_.xz) * _e3544_.x) + (((_e3547_ * _e3548_) * _e3550_.w) * _e3553_.y));
                    point.x = _e3557_.x;
                    point.z = _e3557_.y;
                }
            } else {
                {
                    metal::float4 _e3562_ = global.ranges;
                    if (_e3562_.x > 0.0) {
                        {
                            metal::float4 _e3566_ = global.ranges;
                            metal::float4 _e3570_ = global.ranges;
                            metal::float3 _e3572_ = p_1_;
                            metal::float3 _e3574_ = global.eye;
                            fade = metal::smoothstep(_e3566_.x * 0.64, _e3570_.x, metal::distance(_e3572_.xz, _e3574_.xz));
                            metal::float3 _e3580_ = point;
                            float _e3582_ = fade;
                            metal::float2 _e3583_ = uv;
                            metal::float2 _e3585_ = uv;
                            point.y = _e3580_.y - (_e3582_ * ((_e3583_.x * _e3585_.y) + 0.19));
                        }
                    }
                    metal::float3 _e3592_ = p_1_;
                    float _e4724 = gust(_e3592_.xz, global);
                    push = _e4724;
                    metal::float4 _e3596_ = global.weather;
                    metal::float2 _e3598_ = uv;
                    float _e3603_ = push;
                    float _e3607_ = ripple_1_;
                    metal::float2 _e3611_ = uv;
                    bend_1_ = ((_e3596_.w * _e3598_.y) * ((0.134 + (0.095 * _e3603_)) + (0.022 * _e3607_))) * metal::clamp(_e3611_.x * 2.4, 0.48, 1.32);
                    metal::float3 _e3620_ = point;
                    metal::float3 _e3622_ = point;
                    metal::float2 _e3624_ = global.downwind;
                    float _e3625_ = bend_1_;
                    metal::float2 _e3627_ = _e3622_.xz + (_e3624_ * _e3625_);
                    point.x = _e3627_.x;
                    point.z = _e3627_.y;
                    metal::float3 _e3633_ = point;
                    float _e3636_ = bend_1_;
                    float _e3638_ = bend_1_;
                    point.y = _e3633_.y - ((0.86 * _e3636_) * _e3638_);
                    metal::float3 _e3641_ = N;
                    metal::float3 _e3643_ = N;
                    metal::float2 _e3645_ = global.downwind;
                    float _e3646_ = bend_1_;
                    metal::float2 _e3650_ = _e3643_.xz - ((_e3645_ * _e3646_) * 1.7);
                    N.x = _e3650_.x;
                    N.z = _e3650_.y;
                    metal::float3 _e3655_ = tint;
                    float _e3658_ = push;
                    metal::float4 _e3660_ = global.weather;
                    metal::float2 _e3663_ = uv;
                    tint = _e3655_ * (1.0 + (((0.17 * _e3658_) * _e3660_.w) * _e3663_.y));
                }
            }
        }
    }
    int _e3668_ = kind;
    metal::float2 _e3671_ = uv;
    if (_e3668_ == 28) {
        local_91 = _e3671_.x >= 0.0;
    } else {
        local_91 = false;
    }
    bool _e4829 = local_91;
    if (_e4829) {
        {
            metal::float2 _e3676_ = global.downwind;
            metal::float2 _e3679_ = global.downwind;
            along = metal::float3(_e3676_.x, 0.0, _e3679_.y);
            metal::float3 _e3683_ = along;
            metal::float3 _e3687_ = along;
            side_2_ = metal::float3(-(_e3683_.z), 0.0, _e3687_.x);
            metal::float2 _e3691_ = uv;
            t_1_ = _e3691_.x;
            metal::float4 _e3695_ = global.weather;
            slack_1_ = 1.0 - _e3695_.w;
            float _e3699_ = slack_1_;
            float _e3702_ = t_1_;
            angle_2_ = _e3699_ * (1.24 + (0.156 * _e3702_));
            float _e3707_ = slack_1_;
            float _e3710_ = t_1_;
            pitch = _e3707_ * (1.24 + (0.312 * _e3710_));
            metal::float3 _e3715_ = side_2_;
            metal::float3 _e3716_ = n_1_;
            metal::float3 _e3719_ = along;
            float _e3720_ = pitch;
            float _e3724_ = pitch;
            metal::float3 _e3729_ = n_1_;
            radial_1_ = (_e3715_ * _e3716_.x) + (((_e3719_ * metal::sin(_e3720_)) + metal::float3(0.0, metal::cos(_e3724_), 0.0)) * _e3729_.y);
            float _e3735_ = global.time;
            float _e3738_ = t_1_;
            metal::float3 _e3742_ = p_1_;
            metal::float3 _e3747_ = p_1_;
            wave = (((7.0 * _e3735_) - (10.0 * _e3738_)) + (0.3 * _e3742_.x)) + (0.17 * _e3747_.z);
            metal::float4 _e3752_ = global.weather;
            float _e3754_ = t_1_;
            float _e3756_ = t_1_;
            ripple_2_ = (_e3752_.w * _e3754_) * _e3756_;
            metal::float3 _e3759_ = point;
            metal::float3 _e3760_ = along;
            float _e3763_ = t_1_;
            float _e3765_ = angle_2_;
            metal::float3 _e3770_ = radial_1_;
            metal::float2 _e3771_ = uv;
            point = _e3759_ + ((_e3760_ * (0.72 + ((2.76 * _e3763_) * metal::cos(_e3765_)))) + (_e3770_ * _e3771_.y));
            metal::float3 _e3777_ = point;
            float _e3781_ = t_1_;
            float _e3783_ = angle_2_;
            float _e3787_ = ripple_2_;
            float _e3789_ = wave;
            point.y = _e3777_.y + (((-2.76 * _e3781_) * metal::sin(_e3783_)) + ((0.055 * _e3787_) * metal::cos(_e3789_)));
            metal::float3 _e3794_ = point;
            metal::float3 _e3795_ = side_2_;
            float _e3798_ = ripple_2_;
            float _e3800_ = wave;
            point = _e3794_ + (((_e3795_ * 0.112) * _e3798_) * metal::sin(_e3800_));
            metal::float3 _e3804_ = radial_1_;
            N = _e3804_;
        }
    }
    int _e3805_ = kind;
    if (_e3805_ == 30) {
        {
            float _e3808_ = global.time;
            metal::float4 _e3809_ = global.weather;
            spinAngle = (_e3808_ * _e3809_.w) * 0.83;
            float _e3815_ = spinAngle;
            float _e3817_ = spinAngle;
            float _e3820_ = spinAngle;
            float _e3822_ = spinAngle;
            metal::float2 _e3827_ = uv;
            blade = metal::float2x2(metal::float2(metal::cos(_e3815_), -(metal::sin(_e3817_))), metal::float2(metal::sin(_e3820_), metal::cos(_e3822_))) * _e3827_;
            metal::float3 _e3830_ = point;
            metal::float3 _e3832_ = point;
            metal::float3 _e3834_ = n_1_;
            metal::float2 _e3836_ = blade;
            metal::float2 _e3839_ = _e3832_.xz + (_e3834_.xz * _e3836_.x);
            point.x = _e3839_.x;
            point.z = _e3839_.y;
            metal::float3 _e3845_ = point;
            metal::float2 _e3847_ = blade;
            point.y = _e3845_.y + _e3847_.y;
            metal::float3 _e3850_ = n_1_;
            metal::float3 _e3854_ = n_1_;
            N = metal::float3(-(_e3850_.z), 0.0, _e3854_.x);
        }
    }
    int _e3857_ = kind;
    if (_e3857_ == 21) {
        {
            metal::float3 _e3860_ = point;
            metal::float3 _e3862_ = point;
            float _e3865_ = global.time;
            metal::float2 _e3867_ = uv;
            float _e3872_ = global.time;
            metal::float2 _e3874_ = uv;
            metal::float2 _e3881_ = uv;
            metal::float2 _e3884_ = _e3862_.xz + ((metal::float2(metal::sin((5.0 * _e3865_) + _e3867_.x), metal::cos((5.0 * _e3872_) + _e3874_.x)) * 0.21) * _e3881_.y);
            point.x = _e3884_.x;
            point.z = _e3884_.y;
            metal::float3 _e3890_ = point;
            float _e3894_ = global.time;
            metal::float2 _e3896_ = uv;
            metal::float2 _e3901_ = uv;
            point.y = _e3890_.y + ((0.075 * metal::sin((10.0 * _e3894_) + _e3896_.x)) * _e3901_.y);
        }
    }
    int _e3905_ = kind;
    if (_e3905_ == 22) {
        {
            float _e3908_ = global.time;
            if (_e3908_ > 0.0) {
                metal::float3 _e3914_ = global.eye;
                metal::float3 _e3915_ = p_1_;
                local_39_ = 1.0 - metal::smoothstep(15.0, 37.0, metal::distance(_e3914_, _e3915_));
            } else {
                local_39_ = 0.0;
            }
            float _e3921_ = local_39_;
            alert = _e3921_;
            metal::float3 _e3924_ = point;
            metal::float2 _e3926_ = uv;
            float _e3931_ = global.time;
            metal::float2 _e3934_ = uv;
            float _e3943_ = alert;
            point.y = _e3924_.y - (_e3926_.y * metal::mix(0.23 * (0.5 + (0.5 * metal::sin((_e3931_ * 1.41) + _e3934_.x))), -0.076, _e3943_));
        }
    }
    int _e3947_ = kind;
    if (_e3947_ == 62) {
        {
            metal::float2 _e3950_ = uv;
            phase = metal::floor((_e3950_.x + 3.14159) / 6.2831855);
            float _e3960_ = global.transport;
            float _e3962_ = phase;
            walk = 4.4 * metal::sin((0.2617994 * _e3960_) + (_e3962_ * 1.41));
            float _e3969_ = walk;
            gait = _e3969_ * 4.83;
            metal::float2 _e3973_ = uv;
            float _e3977_ = gait;
            stroke = (_e3973_.y * 0.31) * metal::cos(_e3977_);
            metal::float3 _e3981_ = point;
            metal::float3 _e3983_ = point;
            metal::float2 _e3985_ = uv;
            metal::float2 _e3988_ = uv;
            float _e3992_ = walk;
            float _e3993_ = stroke;
            metal::float2 _e3996_ = _e3983_.xz + (metal::float2(metal::cos(_e3985_.x), metal::sin(_e3988_.x)) * (_e3992_ + _e3993_));
            point.x = _e3996_.x;
            point.z = _e3996_.y;
            metal::float3 _e4002_ = point;
            metal::float3 _e4004_ = st_1_;
            float _e4008_ = walk;
            float _e4009_ = stroke;
            float _e4013_ = gait;
            float _e4016_ = gait;
            metal::float2 _e4022_ = uv;
            float _e4024_ = gait;
            point.y = _e4002_.y + ((((_e4004_.z - 62.0) * (_e4008_ + _e4009_)) + ((0.023 * metal::sin(_e4013_)) * metal::sin(_e4016_))) + (0.116 * metal::max(0.0, _e4022_.y * metal::sin(_e4024_))));
        }
    }
    int _e4031_ = kind;
    int _e4034_ = kind;
    if (!((_e4031_ == 25))) {
        local_92 = _e4034_ == 26;
    } else {
        local_92 = true;
    }
    bool _e5259 = local_92;
    if (_e5259) {
        {
            int _e4038_ = kind;
            if (_e4038_ == 25) {
                float _e4043_ = global.transport;
                local_40_ = 90.0 * metal::sin(0.07853982 * _e4043_);
            } else {
                float _e4048_ = global.transport;
                float _e4051_ = (13.2 * _e4048_) + 132.0;
                local_40_ = (_e4051_ - (metal::floor(_e4051_ / 264.0) * 264.0)) - 132.0;
            }
            float _e4060_ = local_40_;
            journey = _e4060_;
            metal::float3 _e4062_ = point;
            metal::float3 _e4064_ = point;
            metal::float2 _e4066_ = uv;
            float _e4067_ = journey;
            metal::float2 _e4069_ = _e4064_.xz + (_e4066_ * _e4067_);
            point.x = _e4069_.x;
            point.z = _e4069_.y;
            int _e4074_ = kind;
            if (_e4074_ == 25) {
                metal::float3 _e4078_ = point;
                float _e4081_ = journey;
                float _e4083_ = journey;
                float _e4086_ = journey;
                point.y = _e4078_.y + (((0.0015 * _e4081_) * _e4083_) + (0.085 * _e4086_));
            }
        }
    }
    int _e4090_ = kind;
    if (_e4090_ == 13) {
        {
            float _e4093_ = global.transport;
            metal::float2 _e4096_ = uv;
            a_1_ = (_e4093_ * 0.07853982) + _e4096_.y;
            metal::float3 _e4100_ = point;
            metal::float3 _e4102_ = point;
            float _e4104_ = a_1_;
            float _e4108_ = a_1_;
            metal::float2 _e4113_ = _e4102_.xz + metal::float2(metal::sin(_e4104_) * 78.0, metal::cos(_e4108_) * 67.0);
            point.x = _e4113_.x;
            point.z = _e4113_.y;
            metal::float3 _e4119_ = point;
            float _e4122_ = a_1_;
            metal::float2 _e4127_ = uv;
            float _e4131_ = a_1_;
            metal::float2 _e4134_ = uv;
            float _e4141_ = a_1_;
            point.y = _e4119_.y + ((3.0 * metal::sin(_e4122_ * 2.0)) + (_e4127_.x * (0.18 + ((0.38 * metal::sin((_e4131_ * 51.0) + _e4134_.y)) * metal::smoothstep(0.3, 0.9, metal::sin(_e4141_ * 5.0))))));
        }
    }
    int _e4151_ = kind;
    int _e4154_ = kind;
    if (!((_e4151_ == 37))) {
        local_93 = _e4154_ == 38;
    } else {
        local_93 = true;
    }
    bool _e5406 = local_93;
    if (_e5406) {
        {
            metal::float2 _e4158_ = uv;
            seed = metal::dot(_e4158_, metal::float2(0.18, 0.21));
            float _e4164_ = seed;
            float _e4165_ = global.transport;
            swell = _e4164_ + (_e4165_ * 1.5707964);
            int _e4170_ = kind;
            if (_e4170_ == 37) {
                float _e4174_ = seed;
                float _e4175_ = global.transport;
                local_41_ = 0.13 * metal::sin(_e4174_ + (_e4175_ * 0.31415927));
            } else {
                float _e4181_ = seed;
                float _e4182_ = global.transport;
                local_41_ = _e4181_ + (_e4182_ * 0.05235988);
            }
            float _e4187_ = local_41_;
            a_2_ = _e4187_;
            float _e4189_ = a_2_;
            float _e4191_ = a_2_;
            float _e4193_ = a_2_;
            float _e4196_ = a_2_;
            turn = metal::float2x2(metal::float2(metal::cos(_e4189_), metal::sin(_e4191_)), metal::float2(-(metal::sin(_e4193_)), metal::cos(_e4196_)));
            metal::float2 _e4202_ = uv;
            int _e4203_ = kind;
            if (_e4203_ == 38) {
                metal::float2x2 _e4206_ = turn;
                local_42_ = _e4206_ * metal::float2(0.0, -40.0);
            } else {
                local_42_ = metal::float2(0.0);
            }
            metal::float2 _e4215_ = local_42_;
            center = _e4202_ + _e4215_;
            metal::float3 _e4218_ = p_1_;
            metal::float2 _e4220_ = uv;
            local_43_ = _e4218_.xz - _e4220_;
            metal::float4 _e4225_ = global.weather;
            float _e4229_ = swell;
            roll = (0.022 + (0.033 * _e4225_.w)) * metal::sin(_e4229_);
            metal::float3 _e4233_ = point;
            metal::float2 _e4235_ = center;
            metal::float2x2 _e4236_ = turn;
            metal::float2 _e4237_ = local_43_;
            float _e4239_ = roll;
            metal::float3 _e4240_ = p_1_;
            metal::float2 _e4246_ = _e4235_ + (_e4236_ * (_e4237_ + metal::float2(0.0, _e4239_ * _e4240_.y)));
            point.x = _e4246_.x;
            point.z = _e4246_.y;
            metal::float3 _e4252_ = point;
            float _e4255_ = swell;
            float _e4258_ = roll;
            metal::float2 _e4259_ = local_43_;
            point.y = _e4252_.y + ((0.095 * metal::cos(_e4255_)) - (_e4258_ * _e4259_.y));
            metal::float3 _e4264_ = N;
            metal::float2x2 _e4266_ = turn;
            metal::float3 _e4267_ = n_1_;
            metal::float2 _e4269_ = _e4266_ * _e4267_.xz;
            N.x = _e4269_.x;
            N.z = _e4269_.y;
        }
    }
    int _e4274_ = kind;
    if (_e4274_ == 48) {
        {
            metal::float2 _e4277_ = uv;
            t_2_ = _e4277_.x;
            metal::float4 _e4280_ = global.weather;
            metal::float3 _e4284_ = p_1_;
            float _e5548 = gust(_e4284_.xz, global);
            w = metal::clamp(_e4280_.w * (1.0 + (0.24 * _e5548)), 0.0, 1.0);
            float _e4295_ = global.time;
            float _e4298_ = t_2_;
            metal::float2 _e4302_ = uv;
            metal::float3 _e4306_ = p_1_;
            angle_3_ = (((7.4 * _e4295_) - (8.0 * _e4298_)) + (0.41 * _e4302_.y)) + metal::dot(_e4306_.xz, metal::float2(0.11, 0.28));
            metal::float2 _e4314_ = global.downwind;
            metal::float2 _e4317_ = global.downwind;
            side_3_ = metal::float2(-(_e4314_.y), _e4317_.x);
            float _e4323_ = w;
            lift = 0.19 + (1.36 * _e4323_);
            metal::float3 _e4327_ = point;
            metal::float3 _e4329_ = point;
            metal::float2 _e4331_ = global.downwind;
            float _e4334_ = t_2_;
            float _e4336_ = lift;
            metal::float2 _e4341_ = side_3_;
            float _e4342_ = angle_3_;
            float _e4345_ = t_2_;
            float _e4347_ = w;
            metal::float2 _e4352_ = _e4329_.xz + ((_e4331_ * (0.044 + ((1.6 * _e4334_) * metal::sin(_e4336_)))) + ((((_e4341_ * metal::sin(_e4342_)) * _e4345_) * _e4347_) * 0.19));
            point.x = _e4352_.x;
            point.z = _e4352_.y;
            metal::float3 _e4358_ = point;
            metal::float2 _e4361_ = uv;
            float _e4366_ = t_2_;
            float _e4368_ = lift;
            float _e4372_ = w;
            float _e4374_ = angle_3_;
            point.y = _e4358_.y - (((0.86 * _e4361_.y) + 0.03) + (_e4366_ * ((1.6 * metal::cos(_e4368_)) + ((0.06 * _e4372_) * metal::sin(_e4374_ * 1.27)))));
            metal::float2 _e4383_ = side_3_;
            metal::float2 _e4386_ = side_3_;
            metal::float2 _e4389_ = global.downwind;
            metal::float2 _e4392_ = global.downwind;
            float _e4395_ = angle_3_;
            float _e4398_ = t_2_;
            float _e4400_ = w;
            N = metal::normalize(metal::float3(_e4383_.x, 0.18, _e4386_.y) + ((((metal::float3(_e4389_.x, 0.0, _e4392_.y) * metal::cos(_e4395_)) * _e4398_) * _e4400_) * 1.1));
        }
    }
    int _e4406_ = kind;
    if (_e4406_ == 49) {
        {
            float _e4409_ = global.time;
            if (_e4409_ > 0.0) {
                metal::float3 _e4415_ = n_1_;
                metal::float3 _e4420_ = global.eye;
                metal::float3 _e4421_ = p_1_;
                local_44_ = 1.0 - metal::smoothstep(5.0, 27.0 + (_e4415_.y * 2.3), metal::distance(_e4420_, _e4421_));
            } else {
                local_44_ = 0.0;
            }
            float _e4427_ = local_44_;
            lift_1_ = _e4427_;
            float _e4429_ = global.time;
            metal::float3 _e4432_ = n_1_;
            flap = metal::sin((_e4429_ * 32.0) + (_e4432_.y * 3.0));
            metal::float3 _e4439_ = n_1_;
            away = _e4439_.xz;
            metal::float3 _e4442_ = point;
            metal::float3 _e4444_ = point;
            metal::float2 _e4446_ = away;
            metal::float2 _e4447_ = uv;
            float _e4449_ = lift_1_;
            metal::float3 _e4451_ = n_1_;
            metal::float2 _e4457_ = away;
            metal::float2 _e4460_ = away;
            metal::float2 _e4463_ = uv;
            float _e4468_ = lift_1_;
            metal::float2 _e4473_ = _e4444_.xz + ((_e4446_ * (_e4447_.y + (_e4449_ * (6.0 + _e4451_.y)))) + ((metal::float2(-(_e4457_.y), _e4460_.x) * _e4463_.x) * (0.34 + (0.66 * _e4468_))));
            point.x = _e4473_.x;
            point.z = _e4473_.y;
            metal::float3 _e4479_ = point;
            float _e4481_ = lift_1_;
            metal::float3 _e4483_ = n_1_;
            metal::float2 _e4487_ = uv;
            float _e4492_ = flap;
            float _e4495_ = lift_1_;
            point.y = _e4479_.y + ((_e4481_ * (4.41 + _e4483_.y)) + (metal::abs(_e4487_.x) * metal::mix(-0.11, _e4492_ * 0.88, _e4495_)));
            N = metal::float3(0.0, 1.0, 0.0);
        }
    }
    int _e4504_ = kind;
    if (_e4504_ == 50) {
        {
            float _e4507_ = global.transport;
            metal::float2 _e4510_ = uv;
            a_3_ = (_e4507_ * 0.14279966) + (_e4510_.x * 0.012);
            float _e4516_ = a_3_;
            float _e4518_ = a_3_;
            float _e4520_ = a_3_;
            float _e4523_ = a_3_;
            orbit = metal::float2x2(metal::float2(metal::cos(_e4516_), metal::sin(_e4518_)), metal::float2(-(metal::sin(_e4520_)), metal::cos(_e4523_)));
            metal::float3 _e4529_ = p_1_;
            metal::float2 _e4531_ = uv;
            local_45_ = _e4529_.xz - _e4531_;
            metal::float3 _e4534_ = point;
            metal::float2 _e4536_ = uv;
            metal::float2x2 _e4537_ = orbit;
            metal::float2 _e4538_ = local_45_;
            metal::float2 _e4544_ = _e4536_ + (_e4537_ * (_e4538_ + metal::float2(138.0, 0.0)));
            point.x = _e4544_.x;
            point.z = _e4544_.y;
            metal::float3 _e4550_ = point;
            metal::float2 _e4552_ = local_45_;
            float _e4557_ = a_3_;
            point.y = _e4550_.y + ((_e4552_.x * 0.28) + (6.0 * metal::sin(_e4557_ * 2.0)));
            metal::float3 _e4564_ = N;
            metal::float2x2 _e4566_ = orbit;
            metal::float3 _e4567_ = n_1_;
            metal::float2 _e4569_ = _e4566_ * _e4567_.xz;
            N.x = _e4569_.x;
            N.z = _e4569_.y;
        }
    }
    int _e4574_ = kind;
    if (_e4574_ == 51) {
        {
            float _e4577_ = global.time;
            metal::float3 _e4580_ = n_1_;
            metal::float3 _e4585_ = n_1_;
            age_2_ = metal::fract((_e4577_ * (0.24 + (0.075 * _e4580_.z))) + _e4585_.z);
            float _e4590_ = global.time;
            metal::float3 _e4593_ = n_1_;
            a_4_ = (_e4590_ * 6.0) + (_e4593_.z * 15.0);
            float _e4602_ = age_2_;
            float _e4608_ = age_2_;
            size = (0.112 * metal::smoothstep(0.0, 0.12, _e4602_)) * (1.0 - metal::smoothstep(0.78, 1.0, _e4608_));
            float _e4613_ = global.time;
            float _e4616_ = global.season;
            if (!((_e4613_ == 0.0))) {
                local_94 = _e4616_ == 2.0;
            } else {
                local_94 = true;
            }
            bool _e5942 = local_94;
            if (_e5942) {
                size = 0.0;
            }
            metal::float4 _e4621_ = global.ranges;
            if (_e4621_.x > 0.0) {
                float _e4625_ = size;
                metal::float4 _e4627_ = global.ranges;
                metal::float4 _e4631_ = global.ranges;
                metal::float3 _e4633_ = p_1_;
                metal::float3 _e4635_ = global.eye;
                size = _e4625_ * (1.0 - metal::smoothstep(_e4627_.x * 0.64, _e4631_.x, metal::distance(_e4633_.xz, _e4635_.xz)));
            }
            metal::float3 _e4641_ = point;
            metal::float3 _e4643_ = point;
            metal::float2 _e4645_ = global.downwind;
            metal::float4 _e4646_ = global.weather;
            float _e4649_ = age_2_;
            float _e4653_ = a_4_;
            float _e4657_ = a_4_;
            metal::float2 _e4665_ = _e4643_.xz + ((((_e4645_ * _e4646_.w) * _e4649_) * 8.4) + (metal::float2(metal::sin(_e4653_ * 0.47), metal::cos(_e4657_ * 0.34)) * 0.46));
            point.x = _e4665_.x;
            point.z = _e4665_.y;
            metal::float3 _e4670_ = point;
            metal::float3 _e4672_ = point;
            float _e4674_ = size;
            float _e4675_ = a_4_;
            float _e4677_ = a_4_;
            float _e4679_ = a_4_;
            float _e4682_ = a_4_;
            metal::float2 _e4688_ = uv;
            metal::float2 _e4690_ = _e4672_.xz + ((_e4674_ * metal::float2x2(metal::float2(metal::cos(_e4675_), metal::sin(_e4677_)), metal::float2(-(metal::sin(_e4679_)), metal::cos(_e4682_)))) * _e4688_);
            point.x = _e4690_.x;
            point.z = _e4690_.y;
            metal::float3 _e4696_ = point;
            float _e4700_ = age_2_;
            float _e4704_ = a_4_;
            float _e4708_ = size;
            metal::float2 _e4709_ = uv;
            float _e4712_ = a_4_;
            point.y = _e4696_.y + (((3.7 * (1.0 - _e4700_)) + (0.35 * metal::sin(_e4704_))) + ((_e4708_ * _e4709_.x) * metal::cos(_e4712_)));
            float _e4717_ = global.season;
            if (_e4717_ != 1.0) {
                tint = metal::float3(0.35, 0.51, 0.08);
            }
            float _e4724_ = a_4_;
            float _e4727_ = a_4_;
            N = metal::normalize(metal::float3(metal::sin(_e4724_), 1.0, metal::cos(_e4727_)));
        }
    }
    int _e4731_ = kind;
    if (_e4731_ == 41) {
        {
            float _e4734_ = global.transport;
            metal::float2 _e4737_ = uv;
            drift = (_e4734_ * 0.02617994) + _e4737_.x;
            float _e4741_ = global.transport;
            metal::float2 _e4744_ = uv;
            heat = (_e4741_ * 0.31415927) + _e4744_.x;
            metal::float3 _e4748_ = point;
            metal::float3 _e4750_ = point;
            float _e4753_ = drift;
            float _e4757_ = drift;
            metal::float2 _e4761_ = global.downwind;
            metal::float4 _e4762_ = global.weather;
            metal::float2 _e4768_ = _e4750_.xz + (metal::float2(28.0 * metal::sin(_e4753_), 23.0 * metal::cos(_e4757_)) + ((_e4761_ * _e4762_.w) * 11.0));
            point.x = _e4768_.x;
            point.z = _e4768_.y;
            metal::float3 _e4774_ = point;
            float _e4778_ = drift;
            float _e4783_ = heat;
            point.y = _e4774_.y + ((5.0 * metal::sin(3.0 * _e4778_)) + (1.46 * metal::sin(_e4783_)));
            float _e4791_ = heat;
            uv.x = metal::smoothstep(0.77, 0.95, metal::cos(_e4791_));
        }
    }
    int _e4794_ = kind;
    if (_e4794_ == 70) {
        {
            metal::float3 _e4797_ = rgb_1_;
            metal::float3 _e4799_ = n_1_;
            float _e4801_ = global.time;
            a_5_ = metal::fract(_e4797_.x + (_e4799_.y * _e4801_));
            float _e4807_ = a_5_;
            float _e4810_ = a_5_;
            arc_1_ = (4.0 * _e4807_) * (1.0 - _e4810_);
            float _e4814_ = global.time;
            if (_e4814_ <= 0.0) {
                {
                    gl_Position = metal::float4(0.0, 0.0, 2.0, 1.0);
                    return;
                }
            }
            metal::float3 _e4822_ = point;
            metal::float3 _e4823_ = n_1_;
            float _e4825_ = a_5_;
            metal::float3 _e4827_ = rgb_1_;
            float _e4829_ = arc_1_;
            metal::float3 _e4831_ = n_1_;
            float _e4833_ = a_5_;
            point = _e4822_ + metal::float3(_e4823_.x * _e4825_, _e4827_.y * _e4829_, _e4831_.z * _e4833_);
            metal::float3 _e4837_ = rgb_1_;
            float _e4840_ = arc_1_;
            radius_2_ = _e4837_.z * metal::min(1.0, _e4840_ * 3.0);
            metal::float3 _e4846_ = point;
            float _e4847_ = radius_2_;
            metal::float3 _e4848_ = global.right;
            metal::float2 _e4849_ = uv;
            metal::float3 _e4852_ = global.up;
            metal::float2 _e4853_ = uv;
            float _e4859_ = a_5_;
            point = _e4846_ + (_e4847_ * ((_e4848_ * _e4849_.x) + ((_e4852_ * _e4853_.y) * (1.0 + (0.85 * metal::abs((2.0 * _e4859_) - 1.0))))));
            float _e4874_ = a_5_;
            tint = metal::float3(1.0, 0.22 + (0.49 * (1.0 - _e4874_)), 0.027);
        }
    }
    int _e4880_ = kind;
    if (_e4880_ == 66) {
        {
            metal::float3 _e4883_ = rgb_1_;
            metal::float2 _e4885_ = global.guidePanel;
            here = _e4883_.x == _e4885_.x;
            metal::float3 _e4889_ = rgb_1_;
            pick = naga_f2i32(metal::abs(_e4889_.y) - 1.0);
            bool _e4897_ = here;
            int _e4898_ = pick;
            metal::float2 _e4899_ = global.guidePanel;
            if (_e4897_) {
                local_95 = _e4898_ == naga_f2i32(_e4899_.y);
            } else {
                local_95 = false;
            }
            bool _e6295 = local_95;
            if (_e6295) {
                local_46_ = 1.0;
            } else {
                local_46_ = 0.0;
            }
            float _e4907_ = local_46_;
            tint.x = _e4907_;
            metal::float3 _e4908_ = rgb_1_;
            if (_e4908_.y < 0.0) {
                {
                    bool _e4912_ = here;
                    if (_e4912_) {
                        int _e4913_ = pick;
                        float _e4915_ = global.guideAngles[_e4913_];
                        local_47_ = _e4915_;
                    } else {
                        metal::float3 _e4916_ = rgb_1_;
                        local_47_ = _e4916_.z;
                    }
                    float _e4919_ = local_47_;
                    a_6_ = _e4919_;
                    float _e4924_ = a_6_;
                    float _e4926_ = a_6_;
                    float _e4929_ = a_6_;
                    float _e4931_ = a_6_;
                    metal::float2 _e4936_ = uv;
                    uv = (metal::float2(272.0, 976.0) + (metal::float2x2(metal::float2(metal::cos(_e4924_), -(metal::sin(_e4926_))), metal::float2(metal::sin(_e4929_), metal::cos(_e4931_))) * _e4936_)) / metal::float2(1024.0);
                }
            }
        }
    }
    metal::float3 _e4942_ = point;
    metal::float3 _e4943_ = global.eye;
    d = _e4942_ - _e4943_;
    metal::float3 _e4946_ = d;
    metal::float3 _e4947_ = global.forward;
    z = metal::dot(_e4946_, _e4947_);
    metal::float3 _e4950_ = d;
    metal::float3 _e4951_ = global.right;
    metal::float2 _e4953_ = global.lens;
    metal::float3 _e4956_ = d;
    metal::float3 _e4957_ = global.up;
    metal::float2 _e4959_ = global.lens;
    float _e4962_ = z;
    float _e4967_ = z;
    gl_Position = metal::float4(metal::dot(_e4950_, _e4951_) * _e4953_.x, metal::dot(_e4956_, _e4957_) * _e4959_.y, (_e4962_ * 1.000009) - 0.26, _e4967_);
    return;
}

void main_1_(
    constant Draw& draw,
    device type_12 const& actors,
    thread uint& actorVarying,
    constant Scene& global,
    thread metal::float3& p_1_,
    thread metal::float3& n_1_,
    thread metal::float3& rgb_1_,
    thread metal::float3& st_1_,
    thread metal::float3& point,
    thread metal::float3& N,
    thread metal::float3& tint,
    thread metal::float3& localPos,
    thread metal::float2& uv,
    thread int& kind,
    thread uint& gl_InstanceIndex_1_,
    thread uint& gl_VertexIndex_1_,
    thread metal::float4& gl_Position,
    constant _mslBufferSizes& _buffer_sizes
) {
    uint _e166_ = gl_InstanceIndex_1_;
    actorVarying = static_cast<uint>(_e166_);
    body(draw, actors, actorVarying, global, p_1_, n_1_, rgb_1_, st_1_, point, N, tint, localPos, uv, kind, gl_InstanceIndex_1_, gl_VertexIndex_1_, gl_Position, _buffer_sizes);
    metal::float4 _e169_1 = gl_Position;
    metal::float4 _e171_1 = gl_Position;
    gl_Position.z = (_e169_1.z + _e171_1.w) * 0.5;
    metal::float4 _e177_ = gl_Position;
    gl_Position.y = -(_e177_.y);
    return;
}

struct main_Input {
    metal::float3 p [[attribute(0)]];
    metal::float3 n [[attribute(1)]];
    metal::float3 rgb [[attribute(2)]];
    metal::float3 st [[attribute(3)]];
};
struct main_Output {
    metal::float3 point [[user(loc0), center_perspective]];
    metal::float3 N [[user(loc1), center_perspective]];
    metal::float3 tint [[user(loc2), center_perspective]];
    metal::float3 localPos [[user(loc3), center_perspective]];
    metal::float2 uv [[user(loc4), center_perspective]];
    int kind [[user(loc5), flat]];
    metal::float4 gl_Position [[position]];
    uint actorVarying [[user(loc6), flat]];
};
}
vertex model_vertex::main_Output model_vertex_main(
  model_vertex::main_Input varyings [[stage_in]]
, uint gl_InstanceIndex [[instance_id]]
, uint gl_VertexIndex [[vertex_id]]
, constant model_vertex::Draw& draw [[buffer(1)]]
, device model_vertex::type_12 const& actors [[buffer(2)]]
, constant model_vertex::Scene& global [[buffer(3)]]
, constant model_vertex::_mslBufferSizes& _buffer_sizes [[buffer(4)]]
) {
    using namespace model_vertex;
    uint actorVarying = {};
    metal::float3 p_1_ = {};
    metal::float3 n_1_ = {};
    metal::float3 rgb_1_ = {};
    metal::float3 st_1_ = {};
    metal::float3 point = {};
    metal::float3 N = {};
    metal::float3 tint = {};
    metal::float3 localPos = {};
    metal::float2 uv = {};
    int kind = {};
    uint gl_InstanceIndex_1_ = {};
    uint gl_VertexIndex_1_ = {};
    metal::float4 gl_Position = {};
    const auto p = varyings.p;
    const auto n = varyings.n;
    const auto rgb = varyings.rgb;
    const auto st = varyings.st;
    bool local = {};
    p_1_ = p;
    n_1_ = n;
    rgb_1_ = rgb;
    st_1_ = st;
    gl_InstanceIndex_1_ = gl_InstanceIndex;
    gl_VertexIndex_1_ = gl_VertexIndex;
    main_1_(draw, actors, actorVarying, global, p_1_, n_1_, rgb_1_, st_1_, point, N, tint, localPos, uv, kind, gl_InstanceIndex_1_, gl_VertexIndex_1_, gl_Position, _buffer_sizes);
    uint _e14 = uint(modelInstanced);
    if (_e14 == 2u) {
        uint _e20 = actorSlot(draw, actorVarying);
        float _e23 = actors[_e20].shade;
        local = _e23 < 0.01;
    } else {
        local = false;
    }
    bool _e27 = local;
    if (_e27) {
        gl_Position = metal::float4(0.0, 0.0, 2.0, 1.0);
    }
    metal::float3 _e187_ = point;
    metal::float3 _e189_ = N;
    metal::float3 _e191_ = tint;
    metal::float3 _e193_ = localPos;
    metal::float2 _e195_ = uv;
    int _e197_ = kind;
    metal::float4 _e199_ = gl_Position;
    uint _e201_ = actorVarying;
    const auto _tmp = VertexOutput {_e187_, _e189_, _e191_, _e193_, _e195_, _e197_, {}, _e199_, _e201_};
    return main_Output { _tmp.point, _tmp.N, _tmp.tint, _tmp.localPos, _tmp.uv, _tmp.kind, _tmp.gl_Position, _tmp.actorVarying };
}

namespace model_fragment {
struct _mslBufferSizes {
    uint size1;
};

struct type_1 {
    metal::float4 inner[66];
};
struct Scene {
    type_1 tyrePlane;
    metal::float2 guidePanel;
    char _pad2[8];
    metal::float4 guideAngles;
    metal::float3 eye;
    metal::float3 forward;
    metal::float3 right;
    metal::float3 up;
    metal::float3 light;
    metal::float2 downwind;
    char _pad9[8];
    metal::float4 weather;
    float time;
    float transport;
    float season;
    float spraySpeed;
    metal::packed_float3 breath;
    int castShadow;
    metal::float2 lens;
    metal::float2 windTravel;
    metal::float4 ranges;
    metal::float3 sky;
    metal::float3 horizon;
    metal::float3 fill;
    metal::float3 beam;
    metal::float3 glow;
    metal::float3 anchor;
    metal::float3x3 sunView;
    int shadows;
    float twilight;
    float front;
    float detailLevel;
    float shelter;
    float seaAir;
    float snowRise;
    char _pad33[4];
    metal::float3 roadFilm;
    metal::float3 boreAxis;
    metal::packed_float3 vent;
    float tube;
    metal::float2 lavaLight;
    char _pad38[8];
    metal::float4 bore;
    metal::float2 cloudTravel;
    char _pad40[8];
    metal::float4 stormBank;
    metal::float4 headlamp;
    int hdr;
    char _pad43[12];
};
struct type_8 {
    metal::float4x4 inner[15];
};
struct type_9 {
    metal::float4 inner[8];
};
struct type_10 {
    metal::float4 inner[3];
};
struct Actor {
    type_8 bones;
    type_9 chain;
    type_10 cogs;
    metal::float3x3 basis;
    metal::float4 cockpit;
    metal::float4 bikeSet;
    metal::float4 trim;
    metal::packed_float3 origin;
    float opacity;
    metal::packed_float3 roadNormal;
    float shade;
    metal::packed_float3 fit;
    float kitIndex;
    metal::packed_float3 drive;
    float shifting;
    metal::packed_float3 accessory;
    int bib;
    metal::float3 flutter;
    metal::float3 hairColor;
    metal::float3 shades;
    metal::float3 jersey;
    metal::float3 complexion;
    metal::float3 helmet;
    metal::float3 shoe;
    metal::float3 paint;
    metal::float2 brakes;
    metal::float2 groom;
    metal::float2 equipment;
    metal::float2 finish;
    metal::float2 freehub;
    metal::float2 spin;
    metal::float2 steer;
    metal::float2 chassis;
};
struct Draw {
    int actor;
    float opacity;
    uint record;
    uint instanced;
};
typedef Actor type_12[1];
struct FragmentOutput {
    metal::float4 pixel;
};
struct type_17 {
    int inner[10];
};
constant float span = 24576.0;
constant float thickness = 740.0;

uint actorSlot(
    constant Draw& draw,
    thread uint& actorVarying_1_
) {
    uint _e2 = draw.record;
    uint _e4 = actorVarying_1_;
    uint _e7 = uint(modelInstanced);
    return (_e7 != 0u) ? _e4 : _e2;
}

float actorFade(
    constant Draw& draw,
    device type_12 const& actors,
    thread uint& actorVarying_1_,
    constant _mslBufferSizes& _buffer_sizes
) {
    uint _e2 = uint(modelInstanced);
    if (_e2 == 1u) {
        uint _e6 = actorSlot(draw, actorVarying_1_);
        float _e9 = actors[_e6].opacity;
        return _e9;
    }
    uint _e12 = uint(modelInstanced);
    if (_e12 == 2u) {
        uint _e16 = actorSlot(draw, actorVarying_1_);
        float _e19 = actors[_e16].shade;
        return _e19;
    }
    float _e22 = draw.opacity;
    return _e22;
}

float gust(
    metal::float2 pos,
    constant Scene& global
) {
    metal::float2 pos_1_ = {};
    metal::float2 q = {};
    pos_1_ = pos;
    metal::float2 _e169_ = pos_1_;
    metal::float2 _e170_ = global.windTravel;
    q = (_e169_ - _e170_) / metal::float2(64.0);
    metal::float2 _e177_ = q;
    metal::float2 _e185_ = q;
    return (0.61 * metal::sin(metal::dot(_e177_, metal::float2(17.0, 8.0)))) + (0.39 * metal::sin(metal::dot(_e185_, metal::float2(-9.0, 29.0))));
}

float noise2_(
    metal::float2 p,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s
) {
    metal::float2 p_1_ = {};
    p_1_ = p;
    metal::float2 _e169_1 = p_1_;
    metal::float4 _e170_1 = grain_t.sample(grain_s, _e169_1);
    return _e170_1.x;
}

float sq(
    float x
) {
    float x_1_ = {};
    x_1_ = x;
    float _e169_2 = x_1_;
    float _e170_2 = x_1_;
    return _e169_2 * _e170_2;
}

int naga_f2i32(float value) {
    return static_cast<int>(metal::clamp(value, -2147483600.0, 2147483500.0));
}

int naga_div(int lhs, int rhs) {
    return lhs / metal::select(rhs, 1, (lhs == (-2147483647 - 1) & rhs == -1) | (rhs == 0));
}

int naga_mod(int lhs, int rhs) {
    int divisor = metal::select(rhs, 1, (lhs == (-2147483647 - 1) & rhs == -1) | (rhs == 0));
    return lhs - (lhs / divisor) * divisor;
}

float numberInk(
    metal::float2 p_2_,
    constant Draw& draw,
    device type_12 const& actors,
    thread uint& actorVarying_1_,
    constant _mslBufferSizes& _buffer_sizes
) {
    metal::float2 p_3_ = {};
    type_17 mask = type_17 {{63, 6, 91, 79, 102, 109, 125, 7, 127, 111}};
    int local = {};
    int local_1_ = {};
    int count = {};
    float x_2_ = {};
    int cell = {};
    int local_2_ = {};
    int local_3_ = {};
    int factor = {};
    int bits = {};
    metal::float2 q_1_ = {};
    float y = {};
    int local_4_ = {};
    int local_5_ = {};
    int local_6_ = {};
    int vertical = {};
    int local_7_ = {};
    int local_8_ = {};
    int horizontal = {};
    float d = 2.0;
    float local_9_ = {};
    float aa = {};
    float local_10_ = {};
    bool local_1 = {};
    p_3_ = p_2_;
    uint _e38 = actorSlot(draw, actorVarying_1_);
    int _e181_ = actors[_e38].bib;
    if (_e181_ >= 100) {
        local_1_ = 3;
    } else {
        uint _e46 = actorSlot(draw, actorVarying_1_);
        int _e185_1 = actors[_e46].bib;
        if (_e185_1 >= 10) {
            local = 2;
        } else {
            local = 1;
        }
        int _e191_ = local;
        local_1_ = _e191_;
    }
    int _e193_ = local_1_;
    count = _e193_;
    metal::float2 _e195_ = p_3_;
    int _e202_ = count;
    x_2_ = ((_e195_.x - 0.5) * 3.45) + (0.5 * static_cast<float>(_e202_));
    float _e207_ = x_2_;
    cell = naga_f2i32(metal::floor(_e207_));
    int _e211_ = cell;
    int _e212_ = count;
    if (_e211_ == as_type<int>(as_type<uint>(_e212_) - as_type<uint>(3))) {
        local_3_ = 100;
    } else {
        int _e217_ = cell;
        int _e218_ = count;
        if (_e217_ == as_type<int>(as_type<uint>(_e218_) - as_type<uint>(2))) {
            local_2_ = 10;
        } else {
            local_2_ = 1;
        }
        int _e225_ = local_2_;
        local_3_ = _e225_;
    }
    int _e227_ = local_3_;
    factor = _e227_;
    uint _e86 = actorSlot(draw, actorVarying_1_);
    int _e229_ = actors[_e86].bib;
    int _e230_ = factor;
    int _e235_ = mask.inner[naga_mod(naga_div(_e229_, _e230_), 10)];
    bits = _e235_;
    float _e237_ = x_2_;
    metal::float2 _e241_ = p_3_;
    q_1_ = metal::float2(metal::fract(_e237_) - 0.5, (_e241_.y - 0.5) * 2.08);
    metal::float2 _e249_ = q_1_;
    y = metal::abs(_e249_.y);
    metal::float2 _e253_ = q_1_;
    if (_e253_.x > 0.0) {
        metal::float2 _e257_ = q_1_;
        if (_e257_.y > 0.0) {
            local_4_ = 2;
        } else {
            local_4_ = 4;
        }
        int _e264_ = local_4_;
        local_6_ = _e264_;
    } else {
        metal::float2 _e265_ = q_1_;
        if (_e265_.y > 0.0) {
            local_5_ = 32;
        } else {
            local_5_ = 16;
        }
        int _e272_ = local_5_;
        local_6_ = _e272_;
    }
    int _e274_ = local_6_;
    vertical = _e274_;
    float _e276_ = y;
    if (_e276_ < 0.3) {
        local_8_ = 64;
    } else {
        metal::float2 _e280_ = q_1_;
        if (_e280_.y > 0.0) {
            local_7_ = 1;
        } else {
            local_7_ = 8;
        }
        int _e287_ = local_7_;
        local_8_ = _e287_;
    }
    int _e289_ = local_8_;
    horizontal = _e289_;
    int _e293_ = bits;
    int _e294_ = vertical;
    if ((_e293_ & _e294_) != 0) {
        float _e298_ = d;
        metal::float2 _e299_ = q_1_;
        float _e305_ = y;
        d = metal::min(_e298_, metal::max(metal::abs(metal::abs(_e299_.x) - 0.31), metal::abs(_e305_ - 0.3) - 0.31));
    }
    int _e313_ = bits;
    int _e314_ = horizontal;
    if ((_e313_ & _e314_) != 0) {
        float _e318_ = d;
        float _e319_ = y;
        int _e320_ = horizontal;
        if (_e320_ == 64) {
            local_9_ = 0.0;
        } else {
            local_9_ = 0.6;
        }
        float _e326_ = local_9_;
        metal::float2 _e329_ = q_1_;
        d = metal::min(_e318_, metal::max(metal::abs(_e319_ - _e326_), metal::abs(_e329_.x) - 0.34));
    }
    metal::float2 _e336_ = p_3_;
    metal::float2 _e337_ = metal::fwidth(_e336_);
    aa = metal::clamp(metal::length(_e337_) * 0.78, 0.007, 0.08);
    int _e345_ = cell;
    int _e348_ = cell;
    int _e349_ = count;
    if (_e345_ >= 0) {
        local_1 = _e348_ < _e349_;
    } else {
        local_1 = false;
    }
    bool _e200 = local_1;
    if (_e200) {
        float _e354_ = aa;
        float _e357_ = aa;
        float _e359_ = d;
        local_10_ = 1.0 - metal::smoothstep(0.083 - _e354_, 0.094 + _e357_, _e359_);
    } else {
        local_10_ = 0.0;
    }
    float _e364_ = local_10_;
    return _e364_;
}

metal::float3 film(
    metal::float3 c,
    constant Scene& global
) {
    metal::float3 c_1_ = {};
    metal::float3 hi = {};
    c_1_ = c;
    int _e169_3 = global.hdr;
    if (_e169_3 != 0) {
        {
            metal::float3 _e172_ = c_1_;
            return metal::max(_e172_, metal::float3(0.0));
        }
    }
    metal::float3 _e176_ = c_1_;
    hi = metal::max(_e176_ - metal::float3(0.79), metal::float3(0.0));
    metal::float3 _e184_ = c_1_;
    metal::float3 _e188_ = hi;
    metal::float3 _e190_ = hi;
    return metal::min(_e184_, metal::float3(0.79)) + (_e188_ / (metal::float3(1.0) + (_e190_ * 4.2)));
}

float visibility(
    float d_1_,
    float facing,
    constant Scene& global,
    metal::depth2d<float, metal::access::sample> occlusion_t,
    metal::sampler occlusion_s,
    thread metal::float3& point_1_
) {
    float d_2_ = {};
    float facing_1_ = {};
    float reach = {};
    metal::float3 q_2_ = {};
    float lit = {};
    float soft = {};
    metal::float2 dxy = {};
    float taps = {};
    bool local_2 = {};
    bool local_3 = {};
    d_2_ = d_1_;
    facing_1_ = facing;
    metal::float4 _e173_ = global.ranges;
    reach = metal::mix(43.0, 19.0, _e173_.z);
    int _e177_1 = global.shadows;
    float _e180_ = d_2_;
    float _e181_1 = reach;
    if (!((_e177_1 == 0))) {
        local_2 = _e180_ > _e181_1;
    } else {
        local_2 = true;
    }
    bool _e29 = local_2;
    if (_e29) {
        return 1.0;
    }
    metal::float3x3 _e187_ = global.sunView;
    metal::float3 _e188_1 = point_1_;
    metal::float3 _e189_ = global.anchor;
    q_2_ = metal::float3(0.5) + (0.5 * (_e187_ * (_e188_1 - _e189_)));
    metal::float3 _e197_ = q_2_;
    float _e202_1 = facing_1_;
    q_2_.z = _e197_.z - ((0.068 + (0.196 * (1.0 - _e202_1))) / 360.0);
    metal::float3 _e209_ = q_2_;
    float _e212_1 = occlusion_t.sample_compare(occlusion_s, _e209_.xy, _e209_.z);
    lit = _e212_1;
    metal::float4 _e215_ = global.ranges;
    float _e221_ = d_2_;
    soft = (1.0 - _e215_.z) * (1.0 - metal::smoothstep(23.0, 28.0, _e221_));
    float _e226_ = soft;
    float _e229_1 = lit;
    if (_e226_ > 0.0) {
        local_3 = _e229_1 > 0.001;
    } else {
        local_3 = false;
    }
    bool _e87 = local_3;
    if (_e87) {
        {
            metal::uint2 _e235_1 = metal::uint2(occlusion_t.get_width(0), occlusion_t.get_height(0));
            dxy = metal::float2(0.77) / static_cast<metal::float2>(static_cast<metal::int2>(_e235_1));
            metal::float3 _e241_1 = q_2_;
            metal::float2 _e242_ = dxy;
            metal::float3 _e247_ = _e241_1 + metal::float3(_e242_.x, _e242_.y, 0.0);
            float _e250_ = occlusion_t.sample_compare(occlusion_s, _e247_.xy, _e247_.z);
            metal::float3 _e251_ = q_2_;
            metal::float2 _e252_ = dxy;
            metal::float3 _e257_1 = _e251_ - metal::float3(_e252_.x, _e252_.y, 0.0);
            float _e260_ = occlusion_t.sample_compare(occlusion_s, _e257_1.xy, _e257_1.z);
            metal::float3 _e262_ = q_2_;
            metal::float2 _e263_ = dxy;
            metal::float2 _e265_1 = dxy;
            metal::float3 _e270_ = _e262_ + metal::float3(_e263_.x, -(_e265_1.y), 0.0);
            float _e273_ = occlusion_t.sample_compare(occlusion_s, _e270_.xy, _e270_.z);
            metal::float3 _e275_ = q_2_;
            metal::float2 _e276_1 = dxy;
            metal::float2 _e279_ = dxy;
            metal::float3 _e283_ = _e275_ + metal::float3(-(_e276_1.x), _e279_.y, 0.0);
            float _e286_ = occlusion_t.sample_compare(occlusion_s, _e283_.xy, _e283_.z);
            taps = ((_e250_ + _e260_) + _e273_) + _e286_;
            float _e289_1 = lit;
            float _e290_ = taps;
            float _e293_1 = soft;
            lit = metal::mix(_e289_1, _e290_ * 0.25, _e293_1 * 0.6666667);
        }
    }
    float _e299_1 = lit;
    float _e301_ = reach;
    float _e304_ = reach;
    float _e305_1 = d_2_;
    return metal::mix(_e299_1, 1.0, metal::smoothstep(_e301_ * 0.67, _e304_, _e305_1));
}

metal::float3 shafts(
    metal::float3 v,
    float d_3_,
    float sun,
    constant Scene& global,
    metal::depth2d<float, metal::access::sample> occlusion_t,
    metal::sampler occlusion_s
) {
    metal::float3 v_1_ = {};
    float d_4_ = {};
    float sun_1_ = {};
    float reach_1_ = {};
    float exposure = 0.0;
    metal::float3 start = {};
    metal::float3 ray = {};
    int i = 0;
    float t = {};
    float scatter = {};
    bool local_4 = {};
    bool local_5 = {};
    bool local_6 = {};
    bool local_7 = {};
    bool local_8 = {};
    v_1_ = v;
    d_4_ = d_3_;
    sun_1_ = sun;
    int _e173_1 = global.shadows;
    metal::float4 _e176_1 = global.ranges;
    float _e181_2 = global.detailLevel;
    float _e185_2 = sun_1_;
    float _e189_1 = d_4_;
    float _e193_1 = global.shelter;
    if (!((_e173_1 == 0))) {
        local_4 = _e176_1.z >= 1.0;
    } else {
        local_4 = true;
    }
    bool _e38 = local_4;
    if (!(_e38)) {
        local_5 = _e181_2 < 1.5;
    } else {
        local_5 = true;
    }
    bool _e45 = local_5;
    if (!(_e45)) {
        local_6 = _e185_2 < 0.46;
    } else {
        local_6 = true;
    }
    bool _e52 = local_6;
    if (!(_e52)) {
        local_7 = _e189_1 < 3.0;
    } else {
        local_7 = true;
    }
    bool _e59 = local_7;
    if (!(_e59)) {
        local_8 = _e193_1 > 0.94;
    } else {
        local_8 = true;
    }
    bool _e66 = local_8;
    if (_e66) {
        return metal::float3(0.0);
    }
    float _e200_ = d_4_;
    reach_1_ = metal::min(29.0, _e200_);
    metal::float3x3 _e207_1 = global.sunView;
    metal::float3 _e209_1 = global.eye;
    metal::float3 _e210_ = global.anchor;
    start = metal::float3(0.5) + ((0.5 * _e207_1) * (_e209_1 - _e210_));
    metal::float3x3 _e217_1 = global.sunView;
    metal::float3 _e219_ = v_1_;
    float _e220_ = reach_1_;
    ray = (0.5 * _e217_1) * (_e219_ * _e220_);
    uint2 loop_bound = uint2(4294967295u);
    bool loop_init = true;
    while(true) {
        if (metal::all(loop_bound == uint2(0u))) { break; }
        loop_bound -= uint2(loop_bound.y == 0u, 1u);
        if (!loop_init) {
            int _e230_1 = i;
            i = as_type<int>(as_type<uint>(_e230_1) + as_type<uint>(1));
        }
        loop_init = false;
        int _e226_1 = i;
        if (!((_e226_1 < 5))) {
            break;
        }
        {
            int _e233_ = i;
            t = (static_cast<float>(_e233_) + 0.5) * 0.2;
            float _e240_ = exposure;
            metal::float3 _e242_1 = start;
            metal::float3 _e243_ = ray;
            float _e244_ = t;
            metal::float3 _e246_ = _e242_1 + (_e243_ * _e244_);
            float _e249_1 = occlusion_t.sample_compare(occlusion_s, _e246_.xy, _e246_.z);
            exposure = _e240_ + (0.2 * _e249_1);
        }
    }
    metal::float4 _e254_ = global.weather;
    float _e259_ = global.front;
    metal::float4 _e263_1 = global.ranges;
    scatter = ((0.082 + (0.147 * _e254_.y)) + (0.061 * _e259_)) * (1.0 - _e263_1.z);
    metal::float3 _e268_ = global.glow;
    float _e269_ = scatter;
    float _e271_ = exposure;
    float _e273_1 = sun_1_;
    float _e277_ = reach_1_;
    float _e282_ = global.shelter;
    metal::float4 _e286_1 = global.weather;
    return (((((_e268_ * _e269_) * _e271_) * metal::pow(_e273_1, 6.0)) * (_e277_ / 29.0)) * (1.0 - _e282_)) * (1.0 - (_e286_1.x * 0.76));
}

float cloudBase(
    constant Scene& global
) {
    metal::float3 _e170_3 = global.eye;
    return metal::max(3720.0, _e170_3.y + 450.0);
}

metal::float2 cloudUV(
    metal::float3 p_4_,
    metal::float3 ray_1_,
    constant Scene& global
) {
    metal::float3 p_5_ = {};
    metal::float3 ray_2_ = {};
    float rise = {};
    p_5_ = p_4_;
    ray_2_ = ray_1_;
    float _e5 = cloudBase(global);
    metal::float3 _e179_ = p_5_;
    rise = metal::max(0.0, (_e5 + 370.0) - _e179_.y);
    metal::float3 _e184_1 = p_5_;
    metal::float3 _e186_ = ray_2_;
    float _e188_2 = rise;
    metal::float3 _e190_1 = ray_2_;
    metal::float2 _e199_ = global.cloudTravel;
    return ((_e184_1.xz + (_e186_.xz * (_e188_2 / metal::max(0.045, _e190_1.y)))) / metal::float2(24576.0)) - _e199_;
}

float cloudCover(
    metal::float2 q_3_,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s
) {
    metal::float2 q_4_ = {};
    float bank = {};
    q_4_ = q_3_;
    metal::float2 _e171_ = q_4_;
    float _e4 = noise2_(_e171_, grain_t, grain_s);
    bank = _e4;
    float _e175_ = bank;
    metal::float2 _e178_ = q_4_;
    float _e9 = noise2_(_e178_ * 3.0, grain_t, grain_s);
    bank = (0.72 * _e175_) + (0.28 * _e9);
    float _e184_2 = bank;
    metal::float4 _e186_1 = global.weather;
    float _e191_1 = global.front;
    return (_e184_2 + (0.115 * _e186_1.x)) + (0.054 * _e191_1);
}

metal::float4 cloudVolume(
    metal::float3 v_2_,
    float sun_2_,
    metal::float2 q_5_,
    float wall,
    metal::float3 low,
    metal::float3 high,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s
) {
    metal::float3 v_3_ = {};
    float sun_3_ = {};
    metal::float2 q_6_ = {};
    float wall_1_ = {};
    metal::float3 low_1_ = {};
    metal::float3 high_1_ = {};
    int local_11_ = {};
    int count_1_ = {};
    float stepSize = {};
    float trans = 1.0;
    float depth = 0.030110678;
    metal::float2 across = {};
    float footprint = {};
    float mip = {};
    float phase = {};
    metal::float3 colour = metal::float3(0.0);
    int j = 0;
    float t_1_ = {};
    float h = {};
    metal::float2 p_6_ = {};
    float broad = {};
    float billow = {};
    float wisp = {};
    float density = {};
    float water = {};
    float absorb = {};
    metal::float2 ahead = {};
    float shadow = {};
    float direct = {};
    metal::float3 scattering = {};
    v_3_ = v_2_;
    sun_3_ = sun_2_;
    q_6_ = q_5_;
    wall_1_ = wall;
    low_1_ = low;
    high_1_ = high;
    float _e181_3 = global.detailLevel;
    if (_e181_3 > 2.5) {
        local_11_ = 7;
    } else {
        local_11_ = 4;
    }
    int _e187_1 = local_11_;
    count_1_ = _e187_1;
    int _e190_2 = count_1_;
    stepSize = 1.0 / static_cast<float>(_e190_2);
    metal::float3 _e200_1 = v_3_;
    float _e202_2 = depth;
    metal::float3 _e203_ = v_3_;
    across = _e200_1.xz * (_e202_2 / metal::max(_e203_.y, 0.06));
    metal::float2 _e210_1 = q_6_;
    metal::float2 _e211_1 = metal::fwidth(_e210_1);
    metal::float2 _e213_ = across;
    float _e215_1 = stepSize;
    footprint = metal::max(metal::length(_e211_1), (metal::length(_e213_) * _e215_1) * 0.63);
    float _e222_ = footprint;
    metal::uint2 _e224_ = metal::uint2(grain_t.get_width(0), grain_t.get_height(0));
    mip = metal::log2(metal::max(1.0, _e222_ * static_cast<float>(static_cast<metal::int2>(_e224_).x)));
    float _e234_ = sun_3_;
    phase = 0.27 + (0.48 * metal::pow(_e234_, 8.0));
    uint2 loop_bound_1 = uint2(4294967295u);
    bool loop_init_1 = true;
    while(true) {
        if (metal::all(loop_bound_1 == uint2(0u))) { break; }
        loop_bound_1 -= uint2(loop_bound_1.y == 0u, 1u);
        if (!loop_init_1) {
            int _e249_2 = j;
            j = as_type<int>(as_type<uint>(_e249_2) + as_type<uint>(1));
        }
        loop_init_1 = false;
        int _e245_ = j;
        if (!((_e245_ < 7))) {
            break;
        }
        {
            int _e252_1 = j;
            int _e253_1 = count_1_;
            if (_e252_1 >= _e253_1) {
                break;
            }
            int _e255_ = j;
            float _e259_1 = stepSize;
            t_1_ = (static_cast<float>(_e255_) + 0.5) * _e259_1;
            float _e262_1 = t_1_;
            float _e265_2 = t_1_;
            h = _e262_1 * (0.65 + (0.35 * _e265_2));
            metal::float2 _e270_1 = q_6_;
            float _e271_1 = h;
            metal::float2 _e274_1 = across;
            p_6_ = _e270_1 + ((_e271_1 - 0.5) * _e274_1);
            metal::float2 _e278_ = p_6_;
            float _e279_1 = mip;
            metal::float4 _e280_1 = grain_t.sample(grain_s, _e278_, metal::level(_e279_1));
            broad = _e280_1.x;
            metal::float2 _e283_1 = p_6_;
            float _e286_2 = h;
            float _e295_ = mip;
            metal::float4 _e298_1 = grain_t.sample(grain_s, (_e283_1 * 3.0) + ((_e286_2 - 0.5) * metal::float2(0.11, -0.087)), metal::level(_e295_ + 1.35));
            billow = _e298_1.x;
            metal::float2 _e301_1 = p_6_;
            float _e304_1 = h;
            float _e311_ = mip;
            metal::float4 _e314_1 = grain_t.sample(grain_s, (_e301_1 * 9.0) + (_e304_1 * metal::float2(-0.31, 0.19)), metal::level(_e311_ + 2.54));
            wisp = _e314_1.x;
            float _e318_1 = broad;
            float _e321_ = billow;
            float _e325_ = wisp;
            metal::float4 _e331_ = global.weather;
            float _e336_1 = global.front;
            float _e340_ = wall_1_;
            density = (((((0.64 * _e318_1) + (0.36 * _e321_)) + (0.2 * (_e325_ - 0.5))) + (0.115 * _e331_.x)) + (0.054 * _e336_1)) + (0.15 * _e340_);
            float _e344_ = density;
            float _e346_ = h;
            float _e189 = sq(_e346_);
            float _e353_ = h;
            density = _e344_ - ((0.15 * _e189) + (0.056 * (1.0 - metal::smoothstep(0.0, 0.21, _e353_))));
            float _e361_ = density;
            water = metal::smoothstep(0.47, 0.6, _e361_);
            float _e365_ = water;
            float _e367_ = stepSize;
            float _e371_ = t_1_;
            metal::float3 _e377_ = v_3_;
            absorb = 1.0 - metal::exp2(((-(_e365_) * _e367_) * (0.65 + (0.7 * _e371_))) * metal::min(10.0, 3.3 / metal::max(_e377_.y, 0.04)));
            metal::float2 _e387_ = p_6_;
            metal::float3 _e388_ = global.light;
            float _e390_ = depth;
            float _e392_ = h;
            metal::float3 _e398_ = global.light;
            ahead = _e387_ + (_e388_.xz * (((_e390_ * (1.0 - _e392_)) * 0.58) / metal::max(0.12, _e398_.y)));
            metal::float2 _e407_ = ahead;
            float _e408_ = mip;
            metal::float4 _e409_ = grain_t.sample(grain_s, _e407_, metal::level(_e408_));
            metal::float4 _e412_ = global.weather;
            float _e417_ = wall_1_;
            shadow = metal::smoothstep(0.38, 0.68, (_e409_.x + (0.11 * _e412_.x)) + (0.14 * _e417_));
            float _e422_ = shadow;
            float _e425_ = h;
            metal::float3 _e431_ = global.light;
            direct = metal::exp2(((-(_e422_) * (1.0 - _e425_)) * 2.8) / metal::max(0.3, _e431_.y));
            metal::float3 _e437_ = low_1_;
            metal::float3 _e440_ = high_1_;
            float _e445_ = h;
            float _e449_ = direct;
            scattering = metal::mix(_e437_ * 0.86, _e440_ * 1.16, metal::float3((0.2 + (0.25 * _e445_)) + (0.55 * _e449_)));
            metal::float3 _e455_ = scattering;
            metal::float3 _e456_ = global.glow;
            float _e457_ = phase;
            float _e459_ = direct;
            float _e462_ = water;
            float _e469_ = sun_3_;
            float _e474_ = water;
            scattering = _e455_ + ((((_e456_ * _e457_) * _e459_) * (1.0 - (_e462_ * 0.5))) * (1.0 + ((1.6 * metal::pow(_e469_, 12.0)) * (1.0 - _e474_))));
            metal::float3 _e480_ = colour;
            float _e481_ = trans;
            float _e482_ = absorb;
            metal::float3 _e484_ = scattering;
            colour = _e480_ + ((_e481_ * _e482_) * _e484_);
            float _e487_ = trans;
            float _e489_ = absorb;
            trans = _e487_ * (1.0 - _e489_);
        }
    }
    metal::float3 _e492_ = colour;
    float _e494_ = trans;
    return metal::float4(_e492_.x, _e492_.y, _e492_.z, 1.0 - _e494_);
}

metal::float3 plume(
    metal::float3 c_2_,
    metal::float3 v_4_,
    float depth_1_,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s
) {
    metal::float3 c_3_ = {};
    metal::float3 v_5_ = {};
    float depth_2_ = {};
    metal::float3 centre = {};
    float t_2_ = {};
    metal::float3 q_7_ = {};
    float h_1_ = {};
    metal::float2 drift = {};
    float radius = {};
    float crosswind = {};
    metal::float2 p_7_ = {};
    float curl = {};
    float haze = {};
    float r = {};
    float density_1_ = {};
    metal::float3 steam = {};
    float fountain = {};
    float flare = {};
    bool local_9 = {};
    bool local_10 = {};
    bool local_11 = {};
    bool local_12 = {};
    bool local_13 = {};
    bool local_14 = {};
    c_3_ = c_2_;
    v_5_ = v_4_;
    depth_2_ = depth_1_;
    metal::float4 _e175_1 = global.bore;
    float _e179_1 = global.tube;
    float _e183_ = depth_2_;
    if (!((_e175_1.w == 0.0))) {
        local_9 = _e179_1 > 0.0;
    } else {
        local_9 = true;
    }
    bool _e37 = local_9;
    if (!(_e37)) {
        local_10 = _e183_ < 230.0;
    } else {
        local_10 = true;
    }
    bool _e44 = local_10;
    if (_e44) {
        metal::float3 _e187_2 = c_3_;
        return _e187_2;
    }
    metal::float3 _e188_3 = global.vent;
    metal::float3 _e189_2 = global.eye;
    centre = _e188_3 - _e189_2;
    metal::float3 _e192_ = centre;
    metal::float3 _e194_ = v_5_;
    metal::float3 _e198_ = v_5_;
    metal::float3 _e200_2 = v_5_;
    t_2_ = metal::dot(_e192_.xz, _e194_.xz) / metal::max(0.01, metal::dot(_e198_.xz, _e200_2.xz));
    float _e206_ = t_2_;
    float _e209_2 = t_2_;
    float _e210_2 = depth_2_;
    float _e213_1 = t_2_;
    if (!((_e206_ <= 0.0))) {
        local_11 = _e209_2 >= _e210_2;
    } else {
        local_11 = true;
    }
    bool _e77 = local_11;
    if (!(_e77)) {
        local_12 = _e213_1 > 9800.0;
    } else {
        local_12 = true;
    }
    bool _e84 = local_12;
    if (_e84) {
        metal::float3 _e217_2 = c_3_;
        return _e217_2;
    }
    float _e218_1 = t_2_;
    metal::float3 _e219_1 = v_5_;
    metal::float3 _e221_1 = centre;
    q_7_ = (_e218_1 * _e219_1) - _e221_1;
    metal::float3 _e224_1 = q_7_;
    metal::float3 _e229_2 = q_7_;
    metal::float3 _e234_1 = q_7_;
    metal::float3 _e236_ = q_7_;
    if (!((_e224_1.y < -115.0))) {
        local_13 = _e229_2.y > 625.0;
    } else {
        local_13 = true;
    }
    bool _e105 = local_13;
    if (!(_e105)) {
        local_14 = metal::dot(_e234_1.xz, _e236_.xz) > 291600.0;
    } else {
        local_14 = true;
    }
    bool _e115 = local_14;
    if (_e115) {
        metal::float3 _e244_1 = c_3_;
        return _e244_1;
    }
    metal::float3 _e245_1 = q_7_;
    h_1_ = metal::clamp(_e245_1.y / 625.0, 0.0, 1.0);
    float _e256_ = h_1_;
    drift = metal::float2(176.0, 38.0) * _e256_;
    float _e261_ = h_1_;
    radius = 58.0 + (206.0 * _e261_);
    metal::float3 _e265_3 = q_7_;
    metal::float2 _e267_ = drift;
    metal::float3 _e269_1 = v_5_;
    metal::float3 _e272_1 = v_5_;
    crosswind = metal::dot(_e265_3.xz - _e267_, metal::float2(-(_e269_1.z), _e272_1.x));
    float _e277_1 = crosswind;
    metal::float3 _e278_1 = q_7_;
    float _e281_ = global.time;
    p_7_ = metal::float2(_e277_1, _e278_1.y - (4.0 * _e281_)) * 0.00105;
    metal::float2 _e289_2 = p_7_;
    float _e292_ = global.time;
    float _e167 = noise2_((0.56 * _e289_2) + metal::float2(0.002 * _e292_), grain_t, grain_s);
    curl = _e167;
    float _e299_2 = curl;
    metal::float2 _e302_ = p_7_;
    float _e306_ = curl;
    float _e177 = noise2_((_e302_ * 1.79) + metal::float2(0.04 * _e306_), grain_t, grain_s);
    metal::float2 _e314_2 = p_7_;
    float _e181 = noise2_(_e314_2 * 3.4, grain_t, grain_s);
    haze = ((0.54 * _e299_2) + (0.31 * _e177)) + (0.15 * _e181);
    float _e321_1 = crosswind;
    float _e322_ = radius;
    float _e325_1 = curl;
    float _e331_1 = radius;
    r = metal::abs(_e321_1 + ((_e322_ * 1.51) * (_e325_1 - 0.5))) / _e331_1;
    float _e337_1 = r;
    float _e341_ = haze;
    metal::float3 _e350_ = q_7_;
    float _e357_1 = h_1_;
    float _e364_1 = t_2_;
    float _e370_ = haze;
    density_1_ = ((((1.0 - metal::smoothstep(0.12, 1.44, (_e337_1 + 0.48) - (1.23 * _e341_))) * metal::smoothstep(-115.0, -24.0, _e350_.y)) * (1.0 - metal::smoothstep(0.25, 1.0, _e357_1))) * (1.0 - metal::smoothstep(4200.0, 9800.0, _e364_1))) * metal::smoothstep(0.09, 0.62, _e370_);
    metal::float3 _e374_ = global.fill;
    metal::float3 _e376_ = global.beam;
    float _e381_ = haze;
    steam = (_e374_ + (0.44 * _e376_)) * (0.14 + (0.77 * _e381_));
    float _e391_ = haze;
    metal::float3 _e394_ = q_7_;
    fountain = 1.0 - metal::smoothstep(-25.0, 185.0 + (52.0 * _e391_), _e394_.y);
    float _e399_ = fountain;
    float _e403_ = r;
    flare = _e399_ * (1.0 - metal::smoothstep(0.25, 1.7, _e403_));
    metal::float3 _e408_1 = steam;
    float _e413_ = flare;
    float _e418_ = global.time;
    float _e421_ = haze;
    steam = _e408_1 + ((metal::float3(1.62, 0.36, 0.055) * _e413_) * (0.78 + (0.22 * metal::sin((0.94 * _e418_) + (4.0 * _e421_)))));
    metal::float3 _e429_ = c_3_;
    metal::float3 _e430_ = steam;
    float _e431_1 = density_1_;
    float _e438_ = flare;
    float _e442_ = t_2_;
    return metal::mix(_e429_, _e430_, metal::float3(_e431_1)) + ((metal::float3(0.31, 0.072, 0.012) * _e438_) * metal::max(0.0, 1.0 - (_e442_ / 8100.0)));
}

metal::float3 skyColour(
    metal::float3 v_6_,
    float sun_4_,
    metal::float3 haze_1_,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s
) {
    metal::float3 v_7_ = {};
    float sun_5_ = {};
    metal::float3 haze_2_ = {};
    float h_2_ = {};
    metal::float3 c_4_ = {};
    float facing_2_ = {};
    float wall_2_ = {};
    float fade = {};
    float night = {};
    metal::float3 low_2_ = {};
    metal::float3 high_2_ = {};
    metal::float2 k = {};
    float mask_1_ = 0.0;
    metal::float4 layer = {};
    float clouds = {};
    float rim = {};
    float moon = {};
    metal::float3 squall = {};
    metal::float2 axis = {};
    metal::float2 intersection = {};
    float col = {};
    float streak = {};
    float drift_1_ = {};
    float veil = {};
    float ca = {};
    metal::float3 arc = {};
    metal::float3 bow = {};
    float shine = {};
    metal::float2 star = {};
    float spark = {};
    bool local_15 = {};
    bool local_16 = {};
    bool local_17 = {};
    bool local_18 = {};
    bool local_19 = {};
    v_7_ = v_6_;
    sun_5_ = sun_4_;
    haze_2_ = haze_1_;
    metal::float3 _e176_2 = v_7_;
    h_2_ = metal::max(0.0, _e176_2.y);
    metal::float3 _e180_1 = haze_2_;
    metal::float3 _e181_4 = global.sky;
    float _e185_3 = h_2_;
    c_4_ = metal::mix(_e180_1, _e181_4, metal::float3(1.0 - metal::exp(-4.6 * _e185_3)));
    metal::float3 _e192_1 = c_4_;
    float _e197_1 = h_2_;
    c_4_ = _e192_1 * (1.0 - (0.43 * metal::smoothstep(0.32, 1.0, _e197_1)));
    metal::float3 _e202_3 = v_7_;
    metal::float4 _e204_ = global.stormBank;
    facing_2_ = metal::dot(_e202_3.xz, _e204_.xy);
    float _e208_ = global.front;
    float _e212_2 = facing_2_;
    float _e218_2 = h_2_;
    wall_2_ = (_e208_ * metal::smoothstep(-0.33, 0.82, _e212_2)) * (1.0 - metal::smoothstep(0.11, 0.56, _e218_2));
    float _e225_1 = h_2_;
    fade = metal::smoothstep(0.038, 0.19, _e225_1);
    metal::float3 _e231_ = global.sky;
    metal::float3 _e233_1 = global.sky;
    night = 1.0 - metal::smoothstep(0.03, 0.19, _e231_.x + _e233_1.y);
    metal::float3 _e243_1 = global.sky;
    float _e249_3 = global.twilight;
    low_2_ = metal::mix(metal::float3(0.54, 0.6, 0.69), (_e243_1 * 0.79) + metal::float3(0.055), metal::float3(_e249_3));
    metal::float3 _e257_2 = global.glow;
    float _e260_1 = night;
    float _e264_1 = global.twilight;
    high_2_ = metal::mix(metal::float3(1.04, 1.025, 1.01), _e257_2 * (0.96 - (0.69 * _e260_1)), metal::float3(_e264_1));
    metal::float3 _e268_1 = global.eye;
    metal::float3 _e269_2 = v_7_;
    metal::float2 _e139 = cloudUV(_e268_1, _e269_2, global);
    k = _e139;
    float _e274_2 = global.detailLevel;
    float _e277_2 = h_2_;
    if (_e274_2 > 1.5) {
        local_15 = _e277_2 > 0.038;
    } else {
        local_15 = false;
    }
    bool _e151 = local_15;
    if (_e151) {
        {
            metal::float3 _e281_1 = v_7_;
            float _e282_1 = sun_5_;
            metal::float2 _e283_2 = k;
            float _e284_ = wall_2_;
            metal::float3 _e285_ = low_2_;
            metal::float3 _e286_3 = high_2_;
            metal::float4 _e158 = cloudVolume(_e281_1, _e282_1, _e283_2, _e284_, _e285_, _e286_3, global, grain_t, grain_s);
            float _e288_ = fade;
            layer = _e158 * _e288_;
            metal::float4 _e291_ = layer;
            mask_1_ = _e291_.w;
            metal::float3 _e293_2 = c_4_;
            float _e295_1 = mask_1_;
            metal::float4 _e298_2 = layer;
            c_4_ = (_e293_2 * (1.0 - _e295_1)) + _e298_2.xyz;
        }
    } else {
        {
            metal::float2 _e301_2 = k;
            float _e172 = cloudCover(_e301_2, global, grain_t, grain_s);
            float _e304_2 = wall_2_;
            clouds = _e172 + (0.15 * _e304_2);
            float _e310_ = clouds;
            metal::float2 _e311_1 = k;
            metal::float3 _e312_ = global.light;
            float _e186 = noise2_(_e311_1 + (_e312_.xz * 0.011), grain_t, grain_s);
            rim = metal::smoothstep(0.028, 0.137, _e310_ - _e186);
            float _e322_1 = fade;
            float _e326_1 = clouds;
            mask_1_ = (0.96 * _e322_1) * metal::smoothstep(0.46, 0.615, _e326_1);
            metal::float3 _e329_1 = c_4_;
            metal::float3 _e330_ = low_2_;
            metal::float3 _e331_2 = high_2_;
            float _e333_ = clouds;
            float _e339_ = rim;
            float _e346_1 = mask_1_;
            c_4_ = metal::mix(_e329_1, metal::mix(_e330_, _e331_2, metal::float3(metal::clamp((0.46 + ((_e333_ - 0.6) * 2.4)) + _e339_, 0.0, 1.0))), metal::float3(_e346_1));
        }
    }
    metal::float3 _e349_1 = c_4_;
    metal::float3 _e350_1 = global.glow;
    float _e352_ = sun_5_;
    float _e357_2 = sun_5_;
    float _e365_1 = sun_5_;
    float _e372_ = mask_1_;
    c_4_ = _e349_1 + ((_e350_1 * (((0.24 * metal::pow(_e352_, 16.0)) + (0.56 * metal::pow(_e357_2, 240.0))) + (2.4 * metal::smoothstep(0.99965, 0.99992, _e365_1)))) * (1.0 - (0.77 * _e372_)));
    metal::float3 _e378_ = v_7_;
    moon = metal::max(0.0, metal::dot(_e378_, metal::float3(0.36097598, 0.270732, -0.8924128)));
    metal::float3 _e392_1 = c_4_;
    float _e398_1 = mask_1_;
    float _e401_ = night;
    float _e404_ = moon;
    float _e411_ = moon;
    c_4_ = _e392_1 + (((metal::float3(0.71, 0.84, 1.0) * (1.0 - _e398_1)) * _e401_) * ((0.32 * metal::pow(_e404_, 190.0)) + (1.83 * metal::smoothstep(0.99956, 0.99966, _e411_))));
    metal::float3 _e421_1 = haze_2_;
    float _e424_ = global.twilight;
    squall = metal::mix(metal::float3(0.18, 0.239, 0.324), _e421_1 * 0.43, metal::float3(_e424_));
    metal::float3 _e428_ = c_4_;
    metal::float3 _e429_1 = squall;
    float _e430_1 = wall_2_;
    float _e433_ = mask_1_;
    c_4_ = metal::mix(_e428_, _e429_1, metal::float3(_e430_1 * (0.31 + (0.44 * _e433_))));
    metal::float4 _e439_ = global.stormBank;
    float _e443_ = facing_2_;
    float _e447_ = h_2_;
    if (_e439_.w > 0.01) {
        local_16 = _e443_ > 0.05;
    } else {
        local_16 = false;
    }
    bool _e318 = local_16;
    if (_e318) {
        local_17 = _e447_ < 0.41;
    } else {
        local_17 = false;
    }
    bool _e324 = local_17;
    if (_e324) {
        {
            metal::float4 _e451_ = global.stormBank;
            metal::float4 _e454_ = global.stormBank;
            axis = metal::float2(-(_e451_.y), _e454_.x);
            metal::float3 _e458_ = global.eye;
            metal::float3 _e460_ = v_7_;
            metal::float4 _e462_1 = global.stormBank;
            float _e464_ = facing_2_;
            intersection = _e458_.xz + (_e460_.xz * (_e462_1.z / _e464_));
            metal::float2 _e469_1 = intersection;
            metal::float2 _e470_ = axis;
            float _e474_1 = h_2_;
            col = (metal::dot(_e469_1, _e470_) * 0.0021) + (_e474_1 * 0.32);
            float _e479_ = col;
            float _e482_1 = h_2_;
            float _e485_ = global.time;
            float _e371 = noise2_(metal::float2(_e479_ * 9.0, (_e482_1 * 1.7) + (_e485_ * 0.017)), grain_t, grain_s);
            streak = _e371;
            float _e493_ = col;
            float _e494_1 = global.time;
            float _e379 = noise2_(metal::float2(_e493_, _e494_1 * 0.009), grain_t, grain_s);
            float _e501_ = streak;
            drift_1_ = (0.62 * _e379) + (0.38 * _e501_);
            float _e509_ = drift_1_;
            float _e512_ = h_2_;
            float _e517_ = facing_2_;
            veil = (1.0 - metal::smoothstep(0.07, 0.26 + (0.12 * _e509_), _e512_)) * metal::smoothstep(0.05, 0.82, _e517_);
            metal::float3 _e521_ = c_4_;
            metal::float3 _e522_ = haze_2_;
            metal::float3 _e523_ = squall;
            metal::float4 _e527_ = global.stormBank;
            float _e529_ = veil;
            float _e533_ = drift_1_;
            c_4_ = metal::mix(_e521_, metal::mix(_e522_, _e523_, metal::float3(0.53)), metal::float3((_e527_.w * _e529_) * (0.15 + (0.58 * _e533_))));
            metal::float3 _e539_ = global.light;
            metal::float3 _e543_ = global.light;
            metal::float4 _e548_ = global.weather;
            if (_e539_.y > 0.025) {
                local_18 = _e543_.y < 0.67;
            } else {
                local_18 = false;
            }
            bool _e439 = local_18;
            if (_e439) {
                local_19 = _e548_.z < 0.01;
            } else {
                local_19 = false;
            }
            bool _e446 = local_19;
            if (_e446) {
                {
                    metal::float3 _e553_ = v_7_;
                    metal::float3 _e554_ = global.light;
                    ca = -(metal::dot(_e553_, _e554_));
                    float _e562_ = ca;
                    arc = metal::float3(0.742, 0.754, 0.766) - metal::float3(_e562_);
                    metal::float3 _e568_ = arc;
                    metal::float3 _e570_ = arc;
                    bow = metal::exp((-9000.0 * _e568_) * _e570_);
                    float _e575_ = global.twilight;
                    metal::float4 _e578_ = global.weather;
                    metal::float4 _e584_ = global.stormBank;
                    float _e587_ = veil;
                    shine = (((1.0 - _e575_) * (1.0 - (_e578_.x * 0.92))) * _e584_.w) * _e587_;
                    metal::float3 _e590_ = c_4_;
                    metal::float3 _e591_ = bow;
                    float _e592_ = shine;
                    float _e596_ = drift_1_;
                    c_4_ = _e590_ + ((_e591_ * _e592_) * (0.057 + (0.15 * _e596_)));
                }
            }
        }
    }
    metal::float3 _e601_ = v_7_;
    metal::float3 _e605_ = v_7_;
    star = (_e601_.xy * 480.0) + metal::float2(_e605_.z * 162.0);
    metal::float2 _e612_ = star;
    metal::float4 _e622_ = grain_t.sample(grain_s, (metal::floor(_e612_) + metal::float2(0.5)) / metal::float2(512.0), metal::bias(-5.0));
    spark = _e622_.y;
    metal::float3 _e625_ = c_4_;
    float _e626_ = night;
    float _e628_ = mask_1_;
    float _e633_ = spark;
    metal::float2 _e638_ = star;
    c_4_ = _e625_ + metal::float3(((_e626_ * (1.0 - _e628_)) * metal::smoothstep(0.996, 1.0, _e633_)) * (0.85 - (0.82 * metal::length(metal::fract(_e638_) - metal::float2(0.5)))));
    metal::float3 _e649_ = c_4_;
    metal::float3 _e655_ = global.fill;
    metal::float4 _e659_ = global.weather;
    return metal::mix(_e649_, metal::float3(0.56, 0.655, 0.717) * (metal::float3(0.42) + _e655_), metal::float3(_e659_.x * 0.65));
}

metal::float3 environment(
    metal::float3 r_1_,
    float roughness,
    metal::float3 haze_3_,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::texture2d<float, metal::access::sample> ridge_t,
    metal::sampler ridge_s
) {
    metal::float3 r_2_ = {};
    float roughness_1_ = {};
    metal::float3 haze_4_ = {};
    float blur = {};
    metal::float3 ground = {};
    metal::float3 above = {};
    float strip = {};
    float key = {};
    float rim_1_ = {};
    float ridgeY = 0.065;
    metal::float2 band = {};
    metal::float3 reflection = {};
    bool local_20 = {};
    bool local_21 = {};
    r_2_ = r_1_;
    roughness_1_ = roughness;
    haze_4_ = haze_3_;
    float _e177_2 = roughness_1_;
    blur = 0.015 + (0.39 * _e177_2);
    metal::float3 _e181_5 = global.fill;
    ground = _e181_5 * metal::float3(0.34, 0.36, 0.29);
    metal::float3 _e188_4 = haze_4_;
    metal::float3 _e189_3 = global.sky;
    metal::float3 _e192_2 = r_2_;
    above = metal::mix(_e188_4, _e189_3, metal::float3(metal::smoothstep(0.0, 0.67, _e192_2.y)));
    metal::uint2 _e199_1 = metal::uint2(grain_t.get_width(0), grain_t.get_height(0));
    if (static_cast<metal::int2>(_e199_1).x == 1) {
        {
            metal::float3 _e204_1 = r_2_;
            strip = metal::abs(metal::dot(_e204_1, metal::float3(0.89, 0.41, -0.19)));
            float _e216_ = blur;
            float _e218_3 = strip;
            key = 1.0 - metal::smoothstep(0.055, 0.075 + _e216_, _e218_3);
            float _e223_ = blur;
            metal::float3 _e226_2 = r_2_;
            rim_1_ = metal::smoothstep(0.89 - _e223_, 1.0, _e226_2.y);
            metal::float3 _e230_2 = ground;
            metal::float3 _e233_2 = above;
            metal::float3 _e237_1 = r_2_;
            float _e245_2 = roughness_1_;
            float _e248_ = key;
            float _e251_1 = rim_1_;
            return metal::mix(_e230_2 * 0.55, _e233_2, metal::float3(0.28 + (0.62 * metal::max(0.0, _e237_1.y)))) + ((1.0 - _e245_2) * metal::float3((1.28 * _e248_) + (1.09 * _e251_1)));
        }
    }
    float _e259_2 = global.detailLevel;
    metal::float4 _e262_2 = global.ranges;
    metal::float3 _e267_1 = r_2_;
    if (_e259_2 > 0.5) {
        local_20 = _e262_2.w < 1.0;
    } else {
        local_20 = false;
    }
    bool _e111 = local_20;
    if (_e111) {
        local_21 = metal::abs(_e267_1.y) < 0.74;
    } else {
        local_21 = false;
    }
    bool _e119 = local_21;
    if (_e119) {
        {
            metal::float3 _e273_2 = r_2_;
            metal::float3 _e275_1 = r_2_;
            metal::float4 _e283_3 = ridge_t.sample(ridge_s, metal::float2(metal::atan2(_e273_2.x, _e275_1.z) / 6.2831855, 0.5), metal::level(0.0));
            band = _e283_3.xy;
            metal::float2 _e286_4 = band;
            float _e290_1 = ridgeY;
            metal::float4 _e291_1 = global.ranges;
            ridgeY = metal::mix(_e286_4.x * 1.3, _e290_1, _e291_1.w);
            metal::float3 _e294_1 = ground;
            metal::float3 _e296_ = global.sky;
            metal::float3 _e299_3 = global.fill;
            metal::float2 _e301_3 = band;
            metal::float3 _e308_ = r_2_;
            metal::float4 _e312_1 = global.ranges;
            ground = metal::mix(_e294_1, metal::mix(0.52 * _e296_, 0.73 * _e299_3, metal::float3(_e301_3.y)), metal::float3(metal::smoothstep(-0.08, 0.15, _e308_.y) * (1.0 - _e312_1.w)));
        }
    }
    metal::float3 _e318_2 = ground;
    metal::float3 _e319_1 = above;
    float _e320_1 = ridgeY;
    float _e321_2 = blur;
    float _e323_ = ridgeY;
    float _e324_ = blur;
    metal::float3 _e326_2 = r_2_;
    reflection = metal::mix(_e318_2, _e319_1, metal::float3(metal::smoothstep(_e320_1 - _e321_2, _e323_ + _e324_, _e326_2.y)));
    metal::float3 _e332_ = reflection;
    metal::float3 _e333_1 = global.fill;
    float _e336_2 = global.shelter;
    return metal::mix(_e332_, _e333_1 * 0.13, metal::float3(_e336_2));
}

metal::float3 lake(
    metal::float3 v_8_,
    float d_5_,
    metal::float3 haze_5_,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s,
    metal::texture2d<float, metal::access::sample> ridge_t,
    metal::sampler ridge_s,
    thread metal::float3& point_1_
) {
    metal::float3 v_9_ = {};
    float d_6_ = {};
    metal::float3 haze_6_ = {};
    metal::float2 q_8_ = {};
    metal::float2 s = metal::float2(0.0);
    float calm = {};
    float chop = {};
    metal::float3 n = {};
    metal::float3 r_3_ = {};
    metal::float2 band_1_ = {};
    float line = {};
    float mount = {};
    metal::float3 above_1_ = {};
    float clouds_1_ = {};
    metal::float3 lit_1_ = {};
    metal::float3 reflection_1_ = {};
    float nv = {};
    float f = {};
    metal::float3 deep = metal::float3(0.012, 0.07, 0.11);
    metal::float3 shallow = metal::float3(0.04, 0.2, 0.19);
    metal::float3 body = {};
    float crest = {};
    metal::float3 c_5_ = {};
    metal::float3 h_3_ = {};
    float nh = {};
    float rough = {};
    float a2_ = {};
    float lobe = {};
    float local_12_ = {};
    float lit_2_ = {};
    metal::float3 glint = {};
    float spark_1_ = {};
    bool local_22 = {};
    v_9_ = v_8_;
    d_6_ = d_5_;
    haze_6_ = haze_5_;
    metal::float3 _e175_2 = point_1_;
    q_8_ = _e175_2.xz;
    metal::float2 _e181_6 = s;
    metal::float2 _e182_ = q_8_;
    float _e187_3 = global.time;
    metal::float4 _e193_2 = grain_t.sample(grain_s, (_e182_ * metal::float2(0.011, 0.016)) + (_e187_3 * metal::float2(0.004, 0.006)));
    s = _e181_6 + ((_e193_2.zw - metal::float2(0.5)) * 1.0);
    metal::float2 _e201_ = s;
    metal::float2 _e210_3 = q_8_;
    float _e214_ = global.time;
    metal::float4 _e220_1 = grain_t.sample(grain_s, ((metal::float2x2(metal::float2(0.8, 0.6), metal::float2(-0.6, 0.8)) * _e210_3) * 0.031) - (_e214_ * metal::float2(0.011, 0.004)));
    s = _e201_ + ((_e220_1.zw - metal::float2(0.5)) * 0.62);
    float _e231_1 = d_6_;
    calm = 1.0 - metal::smoothstep(40.0, 900.0, _e231_1);
    metal::float4 _e235_2 = global.ranges;
    if (_e235_2.w < 1.0) {
        {
            metal::float2 _e239_ = s;
            metal::float2 _e248_1 = q_8_;
            float _e252_2 = global.time;
            metal::float4 _e259_3 = grain_t.sample(grain_s, ((metal::float2x2(metal::float2(0.3, -0.95), metal::float2(0.95, 0.3)) * _e248_1) * 0.083) + (_e252_2 * metal::float2(0.019, -0.012)));
            float _e266_ = calm;
            s = _e239_ + (((_e259_3.zw - metal::float2(0.5)) * 0.42) * _e266_);
            metal::float2 _e269_3 = s;
            metal::float2 _e270_2 = q_8_;
            float _e273_3 = global.time;
            metal::float4 _e280_2 = grain_t.sample(grain_s, (_e270_2 * 0.21) + (_e273_3 * metal::float2(-0.031, 0.027)));
            float _e287_1 = calm;
            float _e289_3 = calm;
            s = _e269_3 + ((((_e280_2.zw - metal::float2(0.5)) * 0.26) * _e287_1) * _e289_3);
        }
    }
    float _e294_2 = calm;
    metal::float4 _e298_3 = global.weather;
    chop = metal::mix(0.16, 0.62, _e294_2) * (1.0 + (0.8 * _e298_3.w));
    metal::float2 _e304_3 = s;
    float _e306_1 = chop;
    metal::float2 _e309_ = s;
    float _e311_2 = chop;
    n = metal::normalize(metal::float3(_e304_3.x * _e306_1, 1.0, _e309_.y * _e311_2));
    metal::float3 _e316_ = v_9_;
    metal::float3 _e317_ = n;
    r_3_ = metal::reflect(_e316_, _e317_);
    metal::float3 _e321_3 = r_3_;
    r_3_.y = metal::abs(_e321_3.y);
    metal::float3 _e324_1 = r_3_;
    metal::float3 _e326_3 = r_3_;
    metal::float4 _e333_2 = ridge_t.sample(ridge_s, metal::float2(metal::atan2(_e324_1.x, _e326_3.z) / 6.2831855, 0.5));
    band_1_ = _e333_2.xy;
    metal::float2 _e336_3 = band_1_;
    line = _e336_3.x * 1.3;
    float _e344_1 = line;
    metal::float3 _e345_1 = r_3_;
    mount = metal::smoothstep(-0.03, 0.03, _e344_1 - _e345_1.y);
    metal::float3 _e350_2 = haze_6_;
    metal::float3 _e351_ = global.sky;
    metal::float3 _e356_ = r_3_;
    above_1_ = metal::mix(_e350_2, _e351_ * 0.92, metal::float3(metal::smoothstep(0.0, 0.55, _e356_.y)));
    float _e362_ = global.detailLevel;
    metal::float4 _e365_2 = global.ranges;
    if (_e362_ > 0.5) {
        local_22 = _e365_2.w < 1.0;
    } else {
        local_22 = false;
    }
    bool _e254 = local_22;
    if (_e254) {
        {
            metal::float3 _e372_1 = point_1_;
            metal::float3 _e373_ = r_3_;
            metal::float2 _e258 = cloudUV(_e372_1, _e373_, global);
            float _e259 = cloudCover(_e258, global, grain_t, grain_s);
            clouds_1_ = metal::smoothstep(0.45, 0.66, _e259);
            metal::float3 _e383_ = global.fill;
            metal::float3 _e389_ = global.glow;
            lit_1_ = metal::mix(metal::float3(0.62, 0.67, 0.74) * (metal::float3(0.5) + (_e383_ * 0.6)), _e389_ * 0.95, metal::float3(0.35));
            metal::float3 _e396_ = above_1_;
            metal::float3 _e397_ = lit_1_;
            float _e398_2 = clouds_1_;
            float _e400_ = mount;
            metal::float3 _e405_ = r_3_;
            metal::float4 _e410_ = global.ranges;
            above_1_ = metal::mix(_e396_, _e397_, metal::float3(((_e398_2 * (1.0 - _e400_)) * metal::smoothstep(0.04, 0.3, _e405_.y)) * (1.0 - _e410_.w)));
        }
    }
    metal::float3 _e416_ = above_1_;
    metal::float3 _e417_1 = global.sky;
    metal::float3 _e420_ = global.fill;
    metal::float2 _e423_ = band_1_;
    float _e429_2 = mount;
    reflection_1_ = metal::mix(_e416_, metal::mix(_e417_1 * 0.5, _e420_ * 0.8, metal::float3(_e423_.y)) * 0.85, metal::float3(_e429_2));
    metal::float3 _e433_1 = reflection_1_;
    float _e436_ = global.front;
    metal::float3 _e441_ = r_3_;
    metal::float4 _e443_1 = global.stormBank;
    reflection_1_ = _e433_1 * (1.0 - ((0.27 * _e436_) * metal::smoothstep(-0.2, 0.75, metal::dot(_e441_.xz, _e443_1.xy))));
    metal::float3 _e450_ = v_9_;
    metal::float3 _e452_ = n;
    nv = metal::clamp(metal::dot(-(_e450_), _e452_), 0.0, 1.0);
    float _e461_ = nv;
    f = 0.02 + (0.98 * metal::pow(1.0 - _e461_, 5.0));
    metal::float3 _e478_ = shallow;
    metal::float3 _e479_1 = deep;
    float _e482_2 = d_6_;
    metal::float3 _e486_ = global.fill;
    metal::float3 _e489_1 = global.beam;
    metal::float3 _e492_1 = global.light;
    body = metal::mix(_e478_, _e479_1, metal::float3(metal::smoothstep(8.0, 140.0, _e482_2))) * ((_e486_ * 0.9) + ((_e489_1 * 0.55) * metal::max(_e492_1.y, 0.0)));
    metal::float2 _e501_1 = s;
    metal::float3 _e503_ = global.light;
    metal::float2 _e506_ = s;
    metal::float3 _e508_ = global.light;
    float _e513_ = calm;
    crest = metal::max(0.0, (_e501_1.x * _e503_.x) + (_e506_.y * _e508_.z)) * _e513_;
    metal::float3 _e516_ = body;
    float _e521_1 = crest;
    metal::float3 _e523_1 = global.beam;
    body = _e516_ + (((metal::float3(0.02, 0.09, 0.07) * _e521_1) * _e523_1) * 0.6);
    metal::float3 _e528_ = body;
    metal::float3 _e529_1 = reflection_1_;
    float _e530_ = f;
    c_5_ = metal::mix(_e528_, _e529_1, metal::float3(_e530_));
    metal::float3 _e534_ = global.light;
    metal::float3 _e535_ = v_9_;
    h_3_ = metal::normalize(_e534_ - _e535_);
    metal::float3 _e539_1 = n;
    metal::float3 _e540_ = h_3_;
    nh = metal::max(metal::dot(_e539_1, _e540_), 0.0);
    float _e547_ = calm;
    metal::float4 _e551_ = global.weather;
    rough = metal::mix(0.05, 0.16, _e547_) * (1.0 + (0.6 * _e551_.w));
    float _e557_ = rough;
    float _e558_ = rough;
    float _e560_ = rough;
    float _e562_1 = rough;
    a2_ = ((_e557_ * _e558_) * _e560_) * _e562_1;
    float _e565_ = a2_;
    float _e567_ = nh;
    float _e568_1 = nh;
    float _e570_1 = a2_;
    float _e468 = sq(((_e567_ * _e568_1) * (_e570_1 - 1.0)) + 1.0);
    lobe = _e565_ / (3.14159 * _e468);
    metal::float3 _e580_ = global.light;
    if (metal::max(_e580_.y, 0.0) > 0.0) {
        local_12_ = 1.0;
    } else {
        local_12_ = 0.0;
    }
    float _e589_ = local_12_;
    lit_2_ = _e589_;
    metal::float3 _e591_1 = global.glow;
    float _e592_1 = lobe;
    float _e594_ = f;
    metal::float4 _e600_ = global.weather;
    float _e605_1 = lit_2_;
    glint = ((((_e591_1 * _e592_1) * _e594_) * 0.25) * (1.0 - (0.9 * _e600_.x))) * _e605_1;
    metal::float2 _e608_ = q_8_;
    float _e611_ = global.time;
    metal::float4 _e618_ = grain_t.sample(grain_s, (_e608_ * 0.9) + (_e611_ * metal::float2(0.05, -0.03)));
    spark_1_ = _e618_.y;
    metal::float3 _e621_ = glint;
    metal::float3 _e622_1 = global.glow;
    float _e625_1 = spark_1_;
    float _e628_1 = nh;
    float _e634_ = calm;
    float _e636_ = lit_2_;
    glint = _e621_ + (((((_e622_1 * metal::smoothstep(0.93, 0.99, _e625_1)) * metal::pow(_e628_1, 300.0)) * 3.0) * _e634_) * _e636_);
    metal::float3 _e639_ = c_5_;
    metal::float3 _e640_ = glint;
    return _e639_ + _e640_;
}

metal::float2 mineral(
    float ice,
    float wet,
    float grit
) {
    float ice_1_ = {};
    float wet_1_ = {};
    float grit_1_ = {};
    float rough_1_ = {};
    ice_1_ = ice;
    wet_1_ = wet;
    grit_1_ = grit;
    float _e177_3 = grit_1_;
    float _e181_7 = ice_1_;
    rough_1_ = metal::mix(0.56 + (0.28 * _e177_3), 0.76, _e181_7);
    float _e184_3 = rough_1_;
    float _e187_4 = grit_1_;
    float _e190_3 = wet_1_;
    float _e194_1 = ice_1_;
    float _e197_2 = wet_1_;
    return metal::float2(metal::mix(_e184_3, 0.21 + (0.18 * _e187_4), _e190_3), metal::mix(metal::mix(0.041, 0.018, _e194_1), 0.02, _e197_2));
}

metal::float3 land(
    thread metal::float3& normal,
    float d_7_,
    thread metal::float2& material,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s,
    thread metal::float3& point_1_,
    thread metal::float3& tint_1_,
    thread metal::float2& uv_1_,
    thread int& kind_1_
) {
    float d_8_ = {};
    float fields = {};
    float cropTone = {};
    metal::float2 pos_2_ = {};
    float y_1_ = {};
    metal::float2 outcrop = {};
    metal::float2 face = {};
    metal::float4 broad_1_ = {};
    metal::float4 mid = {};
    float fine = {};
    metal::float4 closeup = metal::float4(0.5);
    metal::float4 turf = metal::float4(0.5);
    float speckle = 0.5;
    float mixin = {};
    metal::float3 grass = {};
    float dry = {};
    float tussock = {};
    float trees = {};
    metal::float2 farm = {};
    metal::float2 edge = {};
    float furrow = {};
    float head = {};
    float row = {};
    metal::float3 crop = {};
    float openField = {};
    float dune = {};
    metal::float3 sand = {};
    float flecks = {};
    float meadow = {};
    float nearBlades = {};
    metal::float3 v_10_ = {};
    metal::float2 look = {};
    metal::float2 a0_ = metal::float2(1.0, 0.0);
    metal::float2 a1_ = metal::float2(0.7071, 0.7071);
    metal::float2 a2_1_ = metal::float2(0.0, 1.0);
    metal::float2 a3_ = metal::float2(-0.7071, 0.7071);
    metal::float4 w = {};
    metal::float2 k_1_ = metal::float2(0.032, 0.13);
    float s0_ = {};
    float s1_ = {};
    float s2_ = {};
    float s3_ = {};
    float blade = {};
    metal::float3 view = {};
    float across_1_ = {};
    float back = {};
    float steep = {};
    float cliff = {};
    metal::float4 strata = {};
    float crease = {};
    float fracture = {};
    float bed = {};
    float seam = {};
    float gully = {};
    metal::float3 stone = {};
    float seep = {};
    metal::float3 c_6_ = {};
    float line_1_ = {};
    float drift_2_ = {};
    metal::float3 ice_2_ = {};
    float nearSnow = {};
    float ridge = {};
    float crust = {};
    float edgeDist = {};
    float thaw = {};
    metal::float3 grit_2_ = {};
    float snow = {};
    metal::float2 grainSlope = {};
    metal::float2 rockSlope = {};
    metal::float3 slope = {};
    float damp = {};
    d_8_ = d_7_;
    material = metal::float2(0.94, 0.03);
    metal::float3 _e176_3 = tint_1_;
    metal::float3 _e181_8 = point_1_;
    fields = _e176_3.y * (1.0 - metal::smoothstep(960.0, 1240.0, _e181_8.y));
    metal::float2 _e187_5 = uv_1_;
    cropTone = metal::clamp(_e187_5.x, 0.0, 1.0);
    metal::float3 _e193_3 = point_1_;
    pos_2_ = _e193_3.xz;
    metal::float3 _e196_ = point_1_;
    y_1_ = _e196_.y;
    metal::float2 _e199_2 = pos_2_;
    float _e203_1 = y_1_;
    outcrop = _e199_2 + (metal::float2(0.38, 0.75) * _e203_1);
    metal::float2 _e208_1 = pos_2_;
    metal::float2 _e212_3 = pos_2_;
    float _e216_1 = y_1_;
    metal::float2 _e218_4 = pos_2_;
    metal::float2 _e223_1 = pos_2_;
    face = metal::float2((0.88 * _e208_1.x) - (0.47 * _e212_3.y), (_e216_1 + (0.18 * _e218_4.y)) + (0.21 * _e223_1.x));
    metal::float2 _e229_3 = outcrop;
    metal::float4 _e232_ = grain_t.sample(grain_s, _e229_3 * 0.00138);
    broad_1_ = _e232_;
    metal::float2 _e234_2 = outcrop;
    metal::float4 _e241_2 = broad_1_;
    metal::float4 _e247_1 = grain_t.sample(grain_s, (_e234_2 * 0.0097) + ((metal::float2(1.0, -0.23) * _e241_2.x) * 0.22));
    mid = _e247_1;
    metal::float4 _e250_1 = global.ranges;
    float _e254_1 = d_8_;
    fine = 1.0 - (_e250_1.y * metal::smoothstep(16.0, 46.0, _e254_1));
    float _e267_2 = fine;
    if (_e267_2 > 0.0) {
        {
            metal::float4 _e270_3 = closeup;
            metal::float2 _e271_2 = pos_2_;
            metal::float4 _e274_3 = grain_t.sample(grain_s, _e271_2 * 0.079);
            float _e275_2 = fine;
            closeup = metal::mix(_e270_3, _e274_3, metal::float4(_e275_2));
            metal::float4 _e278_2 = turf;
            metal::float2 _e279_2 = pos_2_;
            metal::float4 _e284_1 = grain_t.sample(grain_s, _e279_2 * 0.022, metal::bias(-0.51));
            float _e285_1 = fine;
            turf = metal::mix(_e278_2, _e284_1, metal::float4(_e285_1));
            metal::float2 _e289_4 = pos_2_;
            metal::float4 _e292_1 = grain_t.sample(grain_s, _e289_4 * 0.151);
            float _e294_3 = fine;
            speckle = metal::mix(0.5, _e292_1.y, _e294_3);
        }
    }
    metal::float4 _e297_ = broad_1_;
    metal::float4 _e301_4 = mid;
    metal::float4 _e306_2 = closeup;
    mixin = ((0.47 * _e297_.x) + (0.32 * _e301_4.x)) + (0.21 * _e306_2.x);
    float _e321_4 = mixin;
    grass = metal::mix(metal::float3(0.075, 0.168, 0.055), metal::float3(0.27, 0.355, 0.12), metal::float3(metal::smoothstep(0.2, 0.8, _e321_4)));
    metal::float4 _e329_2 = mid;
    metal::float4 _e333_3 = broad_1_;
    metal::float3 _e339_1 = tint_1_;
    dry = metal::smoothstep(0.52, 0.8, (0.6 * _e329_2.y) + (0.4 * _e333_3.y)) * (1.0 - _e339_1.y);
    metal::float3 _e344_2 = grass;
    float _e349_2 = dry;
    grass = metal::mix(_e344_2, metal::float3(0.4, 0.38, 0.22), metal::float3(_e349_2 * 0.6));
    metal::float3 _e354_1 = grass;
    metal::float3 _e355_ = grass;
    metal::float4 _e363_ = mid;
    grass = metal::mix(_e354_1, _e355_ * metal::float3(0.84, 0.98, 0.9), metal::float3(metal::smoothstep(0.55, 0.25, _e363_.y) * 0.6));
    metal::float4 _e372_2 = turf;
    tussock = metal::smoothstep(0.55, 0.78, _e372_2.x);
    metal::float3 _e376_1 = grass;
    float _e379_ = tussock;
    float _e381_1 = fine;
    grass = _e376_1 * (1.0 - ((0.22 * _e379_) * _e381_1));
    float _e387_1 = d_8_;
    metal::float3 _e389_1 = tint_1_;
    trees = metal::smoothstep(26.0, 146.0, _e387_1) * _e389_1.x;
    metal::float3 _e393_ = grass;
    metal::float4 _e399_1 = mid;
    float _e405_1 = trees;
    grass = metal::mix(_e393_, metal::float3(0.06, 0.19, 0.138) * (0.65 + (_e399_1.x * 0.73)), metal::float3(_e405_1));
    metal::float3 _e408_2 = grass;
    float _e415_ = y_1_;
    grass = metal::mix(_e408_2, metal::float3(0.526, 0.485, 0.274), metal::float3(metal::smoothstep(535.0, 1220.0, _e415_)));
    metal::float2 _e419_ = pos_2_;
    metal::float2 _e424_1 = pos_2_;
    farm = metal::float2(metal::dot(_e419_, metal::float2(0.866, 0.5)), metal::dot(_e424_1, metal::float2(-0.5, 0.866)));
    metal::float2 _e432_ = farm;
    edge = metal::fract(_e432_ / metal::float2(132.0, 88.0));
    metal::float2 _e439_1 = farm;
    metal::float2 _e441_1 = farm;
    float _e444_ = cropTone;
    furrow = metal::mix(_e439_1.x, _e441_1.y, metal::step(0.5, _e444_)) * 5.3;
    metal::float2 _e450_1 = edge;
    metal::float2 _e453_ = edge;
    metal::float2 _e459_1 = edge;
    metal::float2 _e462_2 = edge;
    head = metal::min(metal::min(_e450_1.x, 1.0 - _e453_.x) * 132.0, metal::min(_e459_1.y, 1.0 - _e462_2.y) * 88.0);
    float _e472_ = furrow;
    float _e478_1 = head;
    float _e484_1 = furrow;
    float _e485_1 = metal::fwidth(_e484_1);
    row = ((0.5 + (0.5 * metal::cos(_e472_))) * metal::smoothstep(0.7, 2.6, _e478_1)) * (1.0 - metal::smoothstep(0.9, 3.0, _e485_1));
    float _e498_ = cropTone;
    crop = metal::mix(metal::float3(0.196, 0.395, 0.103), metal::float3(0.835, 0.657, 0.28), metal::float3(_e498_));
    metal::float3 _e502_ = crop;
    metal::float4 _e505_ = mid;
    float _e510_ = row;
    metal::float4 _e514_ = closeup;
    crop = _e502_ * (((0.59 + (0.4 * _e505_.x)) + (0.14 * _e510_)) + (0.22 * _e514_.x));
    metal::float3 _e523_2 = crop;
    metal::float2 _e526_ = edge;
    metal::float2 _e528_1 = edge;
    crop = metal::mix(metal::float3(0.181, 0.289, 0.099), _e523_2, metal::float3(metal::smoothstep(0.011, 0.049, metal::min(_e526_.x, _e528_1.y))));
    metal::float3 _e534_1 = grass;
    metal::float3 _e535_1 = crop;
    float _e536_ = fields;
    grass = metal::mix(_e534_1, _e535_1, metal::float3(_e536_ * 0.87));
    metal::float3 _e542_ = tint_1_;
    float _e548_1 = d_8_;
    float _e555_ = y_1_;
    openField = ((1.0 - _e542_.x) * (1.0 - metal::smoothstep(60.0, 205.0, _e548_1))) * (1.0 - metal::smoothstep(860.0, 1340.0, _e555_));
    metal::float3 _e560_1 = grass;
    metal::float4 _e562_2 = global.weather;
    metal::float2 _e564_ = pos_2_;
    float _e474 = gust(_e564_, global);
    float _e567_1 = openField;
    metal::float3 _e571_ = tint_1_;
    grass = _e560_1 * (1.0 + (((_e562_2.w * _e474) * _e567_1) * (0.11 + (0.08 * _e571_.y))));
    metal::float2 _e578_1 = farm;
    metal::float2 _e583_ = farm;
    metal::float4 _e590_1 = closeup;
    dune = metal::sin(((_e578_1.x * 13.0) + (2.0 * metal::sin(_e583_.y * 1.6))) + (_e590_1.x * 5.0));
    metal::float4 _e603_ = mid;
    float _e608_1 = dune;
    float _e613_ = d_8_;
    sand = metal::float3(0.897, 0.753, 0.516) * ((0.84 + (0.31 * _e603_.x)) + ((0.037 * _e608_1) * (1.0 - metal::smoothstep(5.0, 55.0, _e613_))));
    metal::float3 _e620_ = grass;
    metal::float3 _e621_1 = sand;
    metal::float3 _e622_2 = tint_1_;
    grass = metal::mix(_e620_, _e621_1, metal::float3(_e622_2.z));
    metal::float4 _e628_2 = turf;
    metal::float4 _e633_1 = closeup;
    metal::float3 _e638_1 = tint_1_;
    flecks = (metal::smoothstep(0.69, 0.825, _e628_2.y) * metal::smoothstep(0.495, 0.65, _e633_1.x)) * (1.0 - _e638_1.z);
    metal::float3 _e643_ = grass;
    metal::float4 _e646_ = closeup;
    float _e651_ = speckle;
    metal::float4 _e655_1 = turf;
    grass = _e643_ * (((0.53 + (0.35 * _e646_.x)) + (0.18 * _e651_)) + (0.46 * _e655_1.y));
    metal::float3 _e661_ = tint_1_;
    float _e665_ = trees;
    float _e669_ = fields;
    meadow = ((1.0 - _e661_.z) * (1.0 - _e665_)) * (1.0 - (_e669_ * 0.6));
    float _e678_ = d_8_;
    float _e681_ = meadow;
    float _e683_ = fine;
    nearBlades = ((1.0 - metal::smoothstep(6.0, 38.0, _e678_)) * _e681_) * _e683_;
    float _e686_ = nearBlades;
    if (_e686_ > 0.01) {
        {
            metal::float3 _e689_ = point_1_;
            metal::float3 _e690_ = global.eye;
            v_10_ = metal::normalize(_e689_ - _e690_);
            metal::float3 _e694_ = v_10_;
            look = metal::normalize(_e694_.xz + metal::float2(0.0001));
            metal::float2 _e718_ = look;
            metal::float2 _e719_ = a0_;
            metal::float2 _e721_ = look;
            metal::float2 _e722_ = a1_;
            metal::float2 _e724_ = look;
            metal::float2 _e725_ = a2_1_;
            metal::float2 _e727_ = look;
            metal::float2 _e728_ = a3_;
            w = metal::pow(metal::abs(metal::float4(metal::dot(_e718_, _e719_), metal::dot(_e721_, _e722_), metal::dot(_e724_, _e725_), metal::dot(_e727_, _e728_))), metal::float4(10.0));
            metal::float4 _e736_ = w;
            metal::float4 _e737_ = w;
            metal::float4 _e739_ = w;
            metal::float4 _e742_ = w;
            metal::float4 _e745_ = w;
            w = _e736_ / metal::float4(((_e737_.x + _e739_.y) + _e742_.z) + _e745_.w);
            metal::float2 _e754_ = pos_2_;
            metal::float2 _e755_ = a0_;
            metal::float2 _e757_ = pos_2_;
            metal::float2 _e758_ = a0_;
            metal::float2 _e761_ = a0_;
            metal::float2 _e766_ = k_1_;
            metal::float4 _e768_ = grain_t.sample(grain_s, metal::float2(metal::dot(_e754_, _e755_), metal::dot(_e757_, metal::float2(-(_e758_.y), _e761_.x))) * _e766_);
            s0_ = _e768_.y;
            metal::float2 _e771_ = pos_2_;
            metal::float2 _e772_ = a1_;
            metal::float2 _e774_ = pos_2_;
            metal::float2 _e775_ = a1_;
            metal::float2 _e778_ = a1_;
            metal::float2 _e783_ = k_1_;
            metal::float4 _e788_ = grain_t.sample(grain_s, (metal::float2(metal::dot(_e771_, _e772_), metal::dot(_e774_, metal::float2(-(_e775_.y), _e778_.x))) * _e783_) + metal::float2(0.37));
            s1_ = _e788_.y;
            metal::float2 _e791_ = pos_2_;
            metal::float2 _e792_ = a2_1_;
            metal::float2 _e794_ = pos_2_;
            metal::float2 _e795_ = a2_1_;
            metal::float2 _e798_ = a2_1_;
            metal::float2 _e803_ = k_1_;
            metal::float4 _e808_ = grain_t.sample(grain_s, (metal::float2(metal::dot(_e791_, _e792_), metal::dot(_e794_, metal::float2(-(_e795_.y), _e798_.x))) * _e803_) + metal::float2(0.71));
            s2_ = _e808_.y;
            metal::float2 _e811_ = pos_2_;
            metal::float2 _e812_ = a3_;
            metal::float2 _e814_ = pos_2_;
            metal::float2 _e815_ = a3_;
            metal::float2 _e818_ = a3_;
            metal::float2 _e823_ = k_1_;
            metal::float4 _e828_ = grain_t.sample(grain_s, (metal::float2(metal::dot(_e811_, _e812_), metal::dot(_e814_, metal::float2(-(_e815_.y), _e818_.x))) * _e823_) + metal::float2(0.19));
            s3_ = _e828_.y;
            metal::float4 _e831_ = w;
            float _e832_ = s0_;
            float _e833_ = s1_;
            float _e834_ = s2_;
            float _e835_ = s3_;
            blade = metal::dot(_e831_, metal::float4(_e832_, _e833_, _e834_, _e835_));
            metal::float3 _e839_ = grass;
            float _e841_ = nearBlades;
            float _e845_ = blade;
            float _e852_ = blade;
            grass = _e839_ * (1.0 + (_e841_ * ((0.9 * metal::smoothstep(0.35, 0.95, _e845_)) - (0.42 * (1.0 - metal::smoothstep(0.05, 0.4, _e852_))))));
        }
    }
    metal::float3 _e860_ = point_1_;
    metal::float3 _e861_ = global.eye;
    view = metal::normalize(_e860_ - _e861_);
    metal::float3 _e868_ = view;
    across_1_ = 1.0 - metal::smoothstep(0.05, 0.55, metal::abs(_e868_.y));
    metal::float3 _e874_ = grass;
    metal::float3 _e880_ = grass;
    float _e886_ = across_1_;
    float _e887_ = meadow;
    float _e890_ = meadow;
    grass = metal::mix(_e874_ * metal::float3(0.86, 0.85, 0.8), _e880_ * metal::float3(1.08, 1.1, 0.94), metal::float3((_e886_ * _e887_) + ((1.0 - _e890_) * 0.5)));
    metal::float3 _e897_ = view;
    metal::float3 _e898_ = global.light;
    float _e904_ = meadow;
    float _e909_ = d_8_;
    back = (metal::pow(metal::max(metal::dot(_e897_, _e898_), 0.0), 4.0) * _e904_) * (1.0 - metal::smoothstep(40.0, 260.0, _e909_));
    metal::float3 _e914_ = grass;
    float _e917_ = back;
    grass = _e914_ * (metal::float3(1.0) + ((0.55 * _e917_) * metal::float3(0.9, 1.0, 0.55)));
    metal::float3 _e927_ = grass;
    float _e933_ = flecks;
    grass = metal::mix(_e927_, metal::float3(0.78, 0.66, 0.42), metal::float3(0.55 * _e933_));
    metal::float3 _e938_ = normal;
    steep = 1.0 - _e938_.y;
    float _e944_ = steep;
    float _e946_ = mixin;
    float _e953_ = y_1_;
    cliff = metal::smoothstep(0.055, 0.3, (_e944_ + (0.27 * (_e946_ - 0.58))) + (metal::smoothstep(425.0, 1310.0, _e953_) * 0.17));
    metal::float2 _e960_ = face;
    metal::float4 _e966_ = mid;
    metal::float4 _e971_ = grain_t.sample(grain_s, (_e960_ * metal::float2(0.0046, 0.0021)) + metal::float2(0.079 * _e966_.x));
    strata = _e971_;
    metal::float4 _e973_ = strata;
    crease = metal::abs(_e973_.x - 0.48);
    metal::float4 _e980_ = strata;
    metal::float4 _e984_ = mid;
    fracture = (0.68 * _e980_.x) + (0.32 * _e984_.x);
    metal::float2 _e989_ = face;
    metal::float4 _e994_ = mid;
    metal::float4 _e999_ = broad_1_;
    bed = ((_e989_.y * 0.34) + (2.72 * _e994_.x)) + (6.25 * _e999_.x);
    float _e1007_ = bed;
    float _e1017_ = bed;
    float _e1018_ = metal::fwidth(_e1017_);
    seam = (1.0 - metal::smoothstep(0.016, 0.085, metal::abs(metal::fract(_e1007_) - 0.5))) * (1.0 - metal::smoothstep(0.13, 0.56, _e1018_));
    metal::float2 _e1026_ = uv_1_;
    gully = metal::smoothstep(0.02, 0.32, 1.0 - _e1026_.y);
    float _e1041_ = fracture;
    stone = metal::mix(metal::float3(0.098, 0.121, 0.171), metal::float3(0.658, 0.597, 0.534), metal::float3(metal::smoothstep(0.22, 0.76, _e1041_)));
    metal::float3 _e1046_ = stone;
    float _e1051_ = crease;
    metal::float4 _e1056_ = closeup;
    stone = _e1046_ * ((0.66 + (0.36 * metal::smoothstep(0.008, 0.082, _e1051_))) + (0.25 * (_e1056_.x - 0.39)));
    metal::float3 _e1063_ = stone;
    metal::float3 _e1064_ = stone;
    metal::float3 _e1070_ = tint_1_;
    stone = metal::mix(_e1063_, _e1064_ * metal::float3(1.37, 0.83, 0.59), metal::float3(_e1070_.z));
    float _e1074_ = gully;
    float _e1077_ = steep;
    float _e1083_ = fracture;
    seep = (_e1074_ * metal::smoothstep(0.18, 0.62, _e1077_)) * (1.0 - metal::smoothstep(0.31, 0.5, _e1083_));
    metal::float3 _e1088_ = stone;
    float _e1091_ = seam;
    float _e1094_ = seep;
    metal::float3 _e1097_ = global.roadFilm;
    stone = _e1088_ * ((1.0 - (0.31 * _e1091_)) - (_e1094_ * (0.12 + (0.28 * _e1097_.x))));
    metal::float3 _e1104_ = grass;
    metal::float3 _e1105_ = stone;
    float _e1106_ = cliff;
    c_6_ = metal::mix(_e1104_, _e1105_, metal::float3(_e1106_));
    metal::float3 _e1110_ = c_6_;
    metal::float3 _e1111_ = stone;
    metal::float2 _e1117_ = uv_1_;
    c_6_ = metal::mix(_e1110_, _e1111_ * metal::float3(0.66, 0.57, 0.56), metal::float3(metal::max(-(_e1117_.x), 0.0)));
    metal::float3 _e1128_ = c_6_;
    float _e1131_ = y_1_;
    c_6_ = metal::mix(metal::float3(0.71, 0.66, 0.47), _e1128_, metal::float3(metal::smoothstep(1.0, 6.0, _e1131_)));
    float _e1135_ = y_1_;
    float _e1136_ = global.snowRise;
    metal::float4 _e1142_ = broad_1_;
    float _e1149_ = fracture;
    float _e1156_ = steep;
    line_1_ = (((metal::min(_e1135_ - _e1136_, 2290.0) - 1490.0) + ((_e1142_.x - 0.5) * 1080.0)) + ((_e1149_ - 0.5) * 785.0)) - (3340.0 * _e1156_);
    float _e1160_ = line_1_;
    float _e1162_ = gully;
    metal::float3 _e1165_ = normal;
    line_1_ = _e1160_ + ((310.0 * _e1162_) - (225.0 * _e1165_.z));
    metal::float4 _e1173_ = mid;
    metal::float4 _e1177_ = broad_1_;
    metal::float4 _e1182_ = closeup;
    drift_2_ = metal::smoothstep(0.19, 0.67, ((0.6 * _e1173_.x) + (0.25 * _e1177_.x)) + (0.15 * _e1182_.x));
    float _e1196_ = drift_2_;
    ice_2_ = metal::mix(metal::float3(0.438, 0.576, 0.749), metal::float3(0.842, 0.889, 0.945), metal::float3(_e1196_));
    float _e1203_ = d_8_;
    nearSnow = 1.0 - metal::smoothstep(24.0, 112.0, _e1203_);
    metal::float4 _e1207_ = closeup;
    metal::float3 _e1212_ = global.light;
    ridge = metal::dot(_e1207_.zw - metal::float2(0.5), _e1212_.xz);
    metal::float4 _e1217_ = closeup;
    metal::float4 _e1223_ = turf;
    float _e1230_ = speckle;
    float _e1236_ = ridge;
    crust = (((0.22 * (_e1217_.x - 0.5)) + (0.19 * (_e1223_.y - 0.5))) + (0.16 * (_e1230_ - 0.5))) + (0.38 * _e1236_);
    metal::float3 _e1240_ = ice_2_;
    float _e1242_ = nearSnow;
    float _e1243_ = crust;
    ice_2_ = _e1240_ * (1.0 + (_e1242_ * _e1243_));
    int _e1247_ = kind_1_;
    if (_e1247_ == 3) {
        {
            metal::float2 _e1250_ = uv_1_;
            metal::float4 _e1253_ = closeup;
            metal::float4 _e1260_ = turf;
            metal::float4 _e1267_ = mid;
            edgeDist = ((_e1250_.x + (1.7 * (_e1253_.x - 0.5))) + (0.63 * (_e1260_.y - 0.5))) + (2.7 * (_e1267_.x - 0.5));
            float _e1277_ = edgeDist;
            float _e1282_ = y_1_;
            float _e1283_ = global.snowRise;
            thaw = (1.0 - metal::smoothstep(4.2, 7.35, _e1277_)) * metal::smoothstep(1360.0, 1510.0, _e1282_ - _e1283_);
            float _e1294_ = speckle;
            metal::float4 _e1298_ = turf;
            metal::float4 _e1303_ = closeup;
            grit_2_ = metal::float3(0.34, 0.309, 0.281) * (((0.26 + (0.58 * _e1294_)) + (0.91 * _e1298_.y)) + (0.25 * _e1303_.x));
            metal::float3 _e1309_ = ice_2_;
            metal::float3 _e1310_ = grit_2_;
            float _e1311_ = thaw;
            metal::float4 _e1316_ = turf;
            float _e1319_ = speckle;
            ice_2_ = metal::mix(_e1309_, _e1310_, metal::float3(_e1311_ * (0.28 + (0.62 * metal::smoothstep(0.29, 0.69, _e1316_.y + (0.25 * (_e1319_ - 0.5)))))));
        }
    }
    float _e1333_ = line_1_;
    snow = metal::smoothstep(-104.0, 215.0, _e1333_);
    metal::float3 _e1336_ = c_6_;
    metal::float3 _e1337_ = ice_2_;
    float _e1338_ = snow;
    c_6_ = metal::mix(_e1336_, _e1337_, metal::float3(_e1338_));
    metal::float4 _e1341_ = mid;
    grainSlope = _e1341_.zw - metal::float2(0.5);
    metal::float4 _e1347_ = strata;
    rockSlope = _e1347_.zw - metal::float2(0.5);
    metal::float2 _e1353_ = grainSlope;
    metal::float2 _e1356_ = grainSlope;
    metal::float2 _e1366_ = rockSlope;
    metal::float2 _e1373_ = rockSlope;
    float _e1377_ = cliff;
    slope = metal::mix(metal::float3(_e1353_.x, 0.0, _e1356_.y) * 0.36, (metal::float3(0.88, 0.0, -0.47) * _e1366_.x) + (metal::float3(0.21, 1.0, 0.18) * _e1373_.y), metal::float3(_e1377_));
    metal::float3 _e1381_ = slope;
    float _e1384_ = snow;
    slope = _e1381_ * (1.0 - (0.58 * _e1384_));
    metal::float3 _e1388_ = normal;
    metal::float3 _e1389_ = slope;
    metal::float3 _e1391_ = normal;
    metal::float3 _e1392_ = slope;
    metal::float3 _e1393_ = normal;
    normal = metal::normalize((_e1388_ - _e1389_) + (_e1391_ * metal::dot(_e1392_, _e1393_)));
    metal::float3 _e1398_ = global.roadFilm;
    float _e1401_ = snow;
    float _e1406_ = gully;
    float _e1410_ = seam;
    float _e1415_ = fracture;
    damp = (_e1398_.x * (1.0 - _e1401_)) * metal::clamp(((0.5 + (0.51 * _e1406_)) + (0.3 * _e1410_)) + (0.45 * (0.5 - _e1415_)), 0.0, 1.0);
    metal::float2 _e1424_ = material;
    float _e1425_ = snow;
    float _e1426_ = damp;
    float _e1427_ = fracture;
    metal::float2 _e1312 = mineral(_e1425_, _e1426_, _e1427_);
    float _e1429_ = cliff;
    float _e1430_ = snow;
    material = metal::mix(_e1424_, _e1312, metal::float2(metal::max(_e1429_, _e1430_)));
    metal::float3 _e1434_ = c_6_;
    metal::float2 _e1435_ = uv_1_;
    metal::float4 _e1440_ = mid;
    float _e1446_ = damp;
    float _e1449_ = cliff;
    return ((_e1434_ * _e1435_.y) * (0.81 + (0.36 * _e1440_.x))) * (1.0 - (_e1446_ * (0.12 + (0.22 * _e1449_))));
}

float band_2_(
    float pos_3_,
    float radius_1_,
    float aa_1_
) {
    float pos_4_ = {};
    float radius_2_ = {};
    float aa_2_ = {};
    pos_4_ = pos_3_;
    radius_2_ = radius_1_;
    aa_2_ = aa_1_;
    float _e176_4 = radius_2_;
    float _e177_4 = aa_2_;
    float _e179_2 = radius_2_;
    float _e180_2 = aa_2_;
    float _e182_1 = pos_4_;
    float _e187_6 = radius_2_;
    float _e188_5 = aa_2_;
    return (1.0 - metal::smoothstep(_e176_4 - _e177_4, _e179_2 + _e180_2, metal::abs(_e182_1))) * metal::min(1.0, _e187_6 / _e188_5);
}

float repeatPaint(
    float metres,
    float period,
    float duty,
    float aa_3_
) {
    float metres_1_ = {};
    float period_1_ = {};
    float duty_1_ = {};
    float aa_4_ = {};
    float t_3_ = {};
    float blur_1_ = {};
    metres_1_ = metres;
    period_1_ = period;
    duty_1_ = duty;
    aa_4_ = aa_3_;
    float _e177_5 = metres_1_;
    float _e178_1 = period_1_;
    t_3_ = metal::abs(metal::fract(_e177_5 / _e178_1) - 0.5);
    float _e186_2 = aa_4_;
    float _e187_7 = period_1_;
    blur_1_ = metal::min(0.5, _e186_2 / _e187_7);
    float _e193_4 = duty_1_;
    float _e195_1 = blur_1_;
    float _e198_1 = duty_1_;
    float _e200_3 = blur_1_;
    float _e202_4 = t_3_;
    float _e205_ = duty_1_;
    float _e208_2 = blur_1_;
    return metal::mix(1.0 - metal::smoothstep((0.5 * _e193_4) - _e195_1, (0.5 * _e198_1) + _e200_3, _e202_4), _e205_, metal::smoothstep(0.12, 0.48, _e208_2));
}

metal::float3 asphalt(
    metal::float3 v_11_,
    metal::float3 normal_1_,
    thread float& worn,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s,
    thread metal::float3& point_1_,
    thread metal::float3& tint_1_,
    thread metal::float2& uv_1_,
    thread int& kind_1_
) {
    metal::float3 v_12_ = {};
    metal::float3 normal_2_ = {};
    metal::float4 g = {};
    metal::float4 fine_1_ = {};
    float repair = {};
    metal::float3 sharedRoad = {};
    float x_3_ = {};
    float line_2_ = {};
    float edge_1_ = {};
    float guide = {};
    float ink = {};
    float x_4_ = {};
    metal::float4 stone_1_ = {};
    metal::float4 aggregate = {};
    float patches = {};
    float coarse = {};
    metal::float3 c_7_ = {};
    float rut = {};
    float cut = {};
    float fade_1_ = {};
    float width = {};
    float bitumen = {};
    float seal = {};
    float drip = {};
    metal::float3 micro = {};
    float w_1_ = {};
    float along = {};
    int style = {};
    float dist = {};
    bool village = {};
    bool yellow = {};
    bool paired = {};
    float paint = {};
    metal::float3 ivory = metal::float3(0.942, 0.94, 0.883);
    float local_13_ = {};
    float shoulder = {};
    float local_14_ = {};
    float local_15_ = {};
    float centre_1_ = {};
    float local_16_ = {};
    float duty_2_ = {};
    float warning = 0.0;
    float side = {};
    float aa_5_ = {};
    float d_9_ = {};
    float outline = {};
    float triangle = {};
    float giveWay = {};
    float lane = {};
    metal::float3 local_17_ = {};
    float stud = {};
    float gravel = {};
    bool local_23 = {};
    bool local_24 = {};
    v_12_ = v_11_;
    normal_2_ = normal_1_;
    worn = 0.0;
    int _e175_3 = kind_1_;
    if (_e175_3 == 39) {
        {
            metal::float3 _e178_2 = point_1_;
            metal::float4 _e182_2 = grain_t.sample(grain_s, _e178_2.xz * 0.051);
            g = _e182_2;
            metal::float3 _e184_4 = point_1_;
            metal::float4 _e188_6 = grain_t.sample(grain_s, _e184_4.xz * 0.17);
            fine_1_ = _e188_6;
            metal::float3 _e190_4 = point_1_;
            float _e86 = noise2_(_e190_4.xz * 0.011, grain_t, grain_s);
            repair = _e86;
            metal::float4 _e204_2 = g;
            metal::float4 _e208_3 = g;
            float _e213_2 = repair;
            sharedRoad = metal::mix(metal::float3(0.15, 0.155, 0.165), metal::float3(0.405, 0.4, 0.392), metal::float3(((_e204_2.x * 0.4) + (_e208_3.y * 0.42)) + (_e213_2 * 0.18)));
            metal::float3 _e220_2 = sharedRoad;
            metal::float4 _e222_1 = fine_1_;
            sharedRoad = _e220_2 + metal::float3(0.075 * (_e222_1.y - 0.5));
            metal::float3 _e229_4 = sharedRoad;
            float _e234_3 = repair;
            sharedRoad = _e229_4 * (1.0 - (0.12 * metal::smoothstep(0.55, 0.62, _e234_3)));
            metal::float2 _e239_1 = uv_1_;
            x_3_ = metal::abs(_e239_1.x);
            float _e243_2 = x_3_;
            metal::float2 _e248_2 = uv_1_;
            float _e250_2 = metal::fwidth(_e248_2.x);
            float _e145 = band_2_(_e243_2 - 3.54, 0.079, metal::max(0.008, _e250_2 * 0.58));
            line_2_ = _e145;
            metal::float3 _e258_ = tint_1_;
            edge_1_ = metal::smoothstep(1.0, 8.0, metal::abs(_e258_.z));
            metal::float3 _e263_2 = tint_1_;
            metal::float3 _e267_3 = tint_1_;
            float _e269_4 = metal::fwidth(_e267_3.y);
            float _e165 = band_2_(_e263_2.y, 0.072, metal::max(0.008, _e269_4 * 0.58));
            guide = _e165;
            float _e275_3 = guide;
            metal::float3 _e276_2 = tint_1_;
            metal::float3 _e281_2 = tint_1_;
            float _e283_4 = metal::fwidth(_e281_2.z);
            float _e180 = repeatPaint(_e276_2.z, 5.5, 0.41, metal::max(0.008, _e283_4 * 0.55));
            guide = _e275_3 * _e180;
            float _e289_5 = line_2_;
            float _e290_2 = edge_1_;
            float _e292_2 = guide;
            metal::float3 _e295_2 = tint_1_;
            ink = metal::max(_e289_5 * _e290_2, _e292_2 * metal::smoothstep(25.0, 32.0, _e295_2.z));
            metal::float3 _e301_5 = sharedRoad;
            float _e306_3 = ink;
            metal::float4 _e309_1 = g;
            sharedRoad = metal::mix(_e301_5, metal::float3(0.942, 0.94, 0.883), metal::float3(_e306_3 * (0.61 + (0.38 * _e309_1.y))));
            metal::float3 _e316_1 = sharedRoad;
            metal::float4 _e323_1 = g;
            float _e328_ = edge_1_;
            float _e331_3 = x_3_;
            metal::float4 _e333_4 = g;
            return metal::mix(_e316_1, metal::float3(0.55, 0.5, 0.44) * (0.64 + (0.71 * _e323_1.y)), metal::float3(_e328_ * metal::smoothstep(3.92, 4.04, _e331_3 + (0.17 * (_e333_4.x - 0.5)))));
        }
    }
    metal::float2 _e343_ = uv_1_;
    x_4_ = metal::abs(_e343_.x);
    metal::float2 _e347_ = uv_1_;
    metal::float4 _e350_3 = grain_t.sample(grain_s, _e347_ * 0.051);
    stone_1_ = _e350_3;
    metal::float2 _e352_1 = uv_1_;
    metal::float4 _e355_1 = grain_t.sample(grain_s, _e352_1 * 0.17);
    aggregate = _e355_1;
    metal::float2 _e357_3 = uv_1_;
    metal::float3 _e362_1 = point_1_;
    float _e266 = noise2_((_e357_3 * metal::float2(0.127, 0.0083)) + (_e362_1.xz * 0.0019), grain_t, grain_s);
    patches = _e266;
    metal::float4 _e369_ = stone_1_;
    metal::float4 _e373_1 = stone_1_;
    float _e378_1 = patches;
    coarse = ((_e369_.y * 0.47) + (_e373_1.x * 0.27)) + (_e378_1 * 0.26);
    float _e391_1 = coarse;
    c_7_ = metal::mix(metal::float3(0.15, 0.155, 0.165), metal::float3(0.405, 0.4, 0.392), metal::float3(_e391_1));
    float _e395_ = x_4_;
    float _e399_2 = patches;
    rut = metal::abs((_e395_ - 1.84) + (0.13 * (_e399_2 - 0.5))) - 0.755;
    float _e410_1 = rut;
    float _e304 = sq(_e410_1);
    worn = metal::exp(-8.0 * _e304);
    float _e414_ = patches;
    metal::float4 _e416_1 = stone_1_;
    metal::float4 _e423_1 = aggregate;
    cut = ((_e414_ + (0.044 * (_e416_1.x - 0.5))) + (0.014 * (_e423_1.x - 0.5))) - 0.59;
    metal::float3 _e434_ = tint_1_;
    metal::float2 _e441_2 = uv_1_;
    float _e443_2 = metal::fwidth(_e441_2.y);
    fade_1_ = metal::smoothstep(5.0, 18.0, metal::abs(_e434_.z)) * (1.0 - metal::smoothstep(0.07, 0.32, _e443_2));
    float _e450_2 = cut;
    float _e451_1 = metal::fwidth(_e450_2);
    width = metal::max(0.009, 0.55 * _e451_1);
    float _e455_1 = width;
    float _e457_1 = width;
    float _e458_1 = cut;
    bitumen = metal::smoothstep(-(_e455_1), _e457_1, _e458_1);
    float _e461_1 = cut;
    float _e463_ = width;
    float _e356 = band_2_(_e461_1, 0.008, _e463_);
    seal = _e356;
    metal::float3 _e466_ = c_7_;
    float _e468_ = fade_1_;
    float _e469_2 = bitumen;
    metal::float4 _e472_1 = aggregate;
    float _e478_2 = seal;
    float _e484_2 = worn;
    c_7_ = _e466_ * (1.0 - ((_e468_ * ((_e469_2 * (0.105 + (0.066 * _e472_1.x))) + (0.14 * _e478_2))) * (1.0 - (0.45 * _e484_2))));
    metal::float3 _e490_ = c_7_;
    float _e492_2 = worn;
    float _e497_ = x_4_;
    metal::float4 _e503_1 = aggregate;
    c_7_ = _e490_ + metal::float3(((0.027 * _e492_2) - (0.018 * metal::exp(-24.0 * _e497_))) + (0.082 * (_e503_1.y - 0.5)));
    float _e513_1 = x_4_;
    float _e404 = sq(_e513_1 - 1.84);
    metal::float2 _e521_2 = uv_1_;
    float _e411 = noise2_(_e521_2 * metal::float2(0.9, 0.06), grain_t, grain_s);
    drip = metal::exp(-7.0 * _e404) * (0.55 + (0.45 * _e411));
    metal::float3 _e531_ = c_7_;
    float _e534_2 = drip;
    c_7_ = _e531_ * (1.0 - (0.15 * _e534_2));
    metal::float3 _e538_ = normal_2_;
    metal::float4 _e539_2 = stone_1_;
    metal::float4 _e544_ = stone_1_;
    micro = metal::normalize(_e538_ + (metal::float3(_e539_2.z - 0.5, 0.0, _e544_.w - 0.5) * 0.29));
    metal::float3 _e554_1 = c_7_;
    metal::float3 _e560_2 = v_12_;
    metal::float3 _e561_ = micro;
    metal::float3 _e563_ = global.light;
    float _e571_1 = worn;
    c_7_ = _e554_1 + ((metal::float3(0.88, 0.908, 0.984) * metal::pow(metal::max(0.0, metal::dot(metal::reflect(_e560_2, _e561_), _e563_)), 23.0)) * (0.056 + (0.063 * _e571_1)));
    metal::float2 _e577_ = uv_1_;
    float _e579_ = metal::fwidth(_e577_.x);
    w_1_ = metal::max(0.008, _e579_ * 0.58);
    metal::float2 _e585_ = uv_1_;
    float _e587_1 = metal::fwidth(_e585_.y);
    along = metal::max(0.008, _e587_1 * 0.55);
    metal::float3 _e592_2 = tint_1_;
    style = naga_f2i32(_e592_2.y + 0.5);
    metal::float3 _e598_ = tint_1_;
    dist = metal::abs(_e598_.z);
    int _e602_ = style;
    village = _e602_ == 4;
    int _e606_ = style;
    yellow = _e606_ == 1;
    bool _e610_ = yellow;
    int _e611_1 = style;
    if (!(_e610_)) {
        local_23 = _e611_1 == 5;
    } else {
        local_23 = true;
    }
    bool _e506 = local_23;
    paired = _e506;
    metal::float4 _e618_1 = stone_1_;
    metal::float4 _e623_ = aggregate;
    metal::float4 _e630_ = aggregate;
    paint = metal::clamp(((0.61 + (0.4 * _e618_1.y)) + (0.22 * _e623_.y)) - (0.46 * metal::smoothstep(0.72, 0.92, _e630_.x)), 0.0, 1.0);
    float _e644_ = x_4_;
    bool _e647_ = village;
    if (_e647_) {
        local_13_ = 0.056;
    } else {
        local_13_ = 0.079;
    }
    float _e651_1 = local_13_;
    float _e652_ = w_1_;
    float _e537 = band_2_(_e644_ - 3.54, _e651_1, _e652_);
    shoulder = _e537;
    bool _e655_2 = village;
    if (_e655_2) {
        float _e656_ = shoulder;
        metal::float2 _e657_ = uv_1_;
        float _e661_1 = along;
        float _e546 = repeatPaint(_e657_.y, 4.0, 0.57, _e661_1);
        shoulder = _e656_ * _e546;
    }
    bool _e664_ = paired;
    if (_e664_) {
        float _e665_1 = x_4_;
        local_14_ = _e665_1 - 0.125;
    } else {
        float _e668_ = x_4_;
        local_14_ = _e668_;
    }
    float _e670_ = local_14_;
    bool _e671_ = paired;
    if (_e671_) {
        local_15_ = 0.057;
    } else {
        local_15_ = 0.069;
    }
    float _e675_ = local_15_;
    float _e676_ = w_1_;
    float _e559 = band_2_(_e670_, _e675_, _e676_);
    centre_1_ = _e559;
    bool _e679_ = village;
    if (_e679_) {
        centre_1_ = 0.0;
    } else {
        int _e681_1 = style;
        int _e684_ = style;
        if (!((_e681_1 == 0))) {
            local_24 = _e684_ == 3;
        } else {
            local_24 = true;
        }
        bool _e572 = local_24;
        if (_e572) {
            {
                int _e688_ = style;
                if (_e688_ == 3) {
                    local_16_ = 0.66;
                } else {
                    local_16_ = 0.33;
                }
                float _e694_1 = local_16_;
                duty_2_ = _e694_1;
                float _e696_ = centre_1_;
                metal::float2 _e698_ = uv_1_;
                float _e701_ = duty_2_;
                float _e702_ = along;
                float _e586 = repeatPaint(_e698_.y, 9.0, _e701_, _e702_);
                float _e706_ = dist;
                centre_1_ = _e696_ * metal::mix(1.0, _e586, metal::smoothstep(22.0, 39.0, _e706_));
            }
        }
    }
    float _e712_ = dist;
    if (_e712_ < 38.0) {
        {
            metal::float2 _e715_ = uv_1_;
            metal::float3 _e717_ = tint_1_;
            side = _e715_.x * metal::sign(_e717_.z);
            float _e722_1 = along;
            aa_5_ = metal::min(_e722_1, 0.35);
            float _e726_ = dist;
            d_9_ = _e726_ - 10.0;
            float _e730_ = side;
            float _e737_1 = d_9_;
            float _e740_ = d_9_;
            outline = metal::max((metal::abs(_e730_ - 1.8) - 0.63) + (0.235 * _e737_1), metal::abs(_e740_) - 1.35);
            float _e746_ = outline;
            float _e748_ = w_1_;
            float _e750_ = aa_5_;
            float _e633 = band_2_(_e746_, 0.085, _e748_ + (0.24 * _e750_));
            triangle = _e633;
            float _e755_1 = dist;
            float _e759_ = aa_5_;
            float _e639 = band_2_(_e755_1 - 3.0, 0.16, _e759_);
            float _e761_1 = side;
            float _e764_ = w_1_;
            float _e644 = repeatPaint(_e761_1, 0.82, 0.65, _e764_);
            giveWay = _e639 * _e644;
            float _e770_ = w_1_;
            float _e772_1 = side;
            float _e776_ = w_1_;
            float _e779_ = side;
            lane = metal::smoothstep(0.16, 0.16 + _e770_, _e772_1) * (1.0 - metal::smoothstep(3.4 - _e776_, 3.4, _e779_));
            float _e784_ = triangle;
            float _e785_ = giveWay;
            float _e787_ = lane;
            warning = metal::max(_e784_, _e785_) * _e787_;
            float _e789_ = centre_1_;
            float _e791_1 = aa_5_;
            float _e794_1 = aa_5_;
            float _e796_ = dist;
            centre_1_ = _e789_ * metal::smoothstep(2.4 - _e791_1, 2.4 + _e794_1, _e796_);
            float _e799_ = shoulder;
            float _e801_ = aa_5_;
            float _e804_ = aa_5_;
            float _e806_ = dist;
            shoulder = _e799_ * metal::smoothstep(0.8 - _e801_, 0.8 + _e804_, _e806_);
        }
    }
    metal::float3 _e809_ = c_7_;
    metal::float3 _e810_ = ivory;
    float _e811_1 = shoulder;
    float _e812_1 = warning;
    float _e814_1 = paint;
    c_7_ = metal::mix(_e809_, _e810_, metal::float3(metal::max(_e811_1, _e812_1) * _e814_1));
    metal::float3 _e818_1 = c_7_;
    bool _e819_ = yellow;
    if (_e819_) {
        local_17_ = metal::float3(1.0, 0.739, 0.139);
    } else {
        metal::float3 _e824_ = ivory;
        local_17_ = _e824_;
    }
    metal::float3 _e826_ = local_17_;
    float _e827_ = centre_1_;
    float _e828_1 = paint;
    c_7_ = metal::mix(_e818_1, _e826_, metal::float3(_e827_ * _e828_1));
    float _e832_1 = x_4_;
    float _e836_ = w_1_;
    float _e713 = band_2_(_e832_1 - 3.31, 0.058, _e836_);
    metal::float2 _e838_ = uv_1_;
    float _e848_ = along;
    float _e728 = band_2_((_e838_.y - (metal::floor(_e838_.y / 12.0) * 12.0)) - 6.0, 0.089, _e848_);
    stud = _e713 * _e728;
    metal::float3 _e852_1 = c_7_;
    float _e857_ = stud;
    float _e860_1 = dist;
    float _e865_ = global.twilight;
    c_7_ = metal::mix(_e852_1, metal::float3(1.08, 0.984, 0.77), metal::float3((_e857_ * metal::smoothstep(3.0, 6.0, _e860_1)) * (0.64 + (0.36 * _e865_))));
    float _e873_ = x_4_;
    metal::float4 _e875_ = aggregate;
    gravel = metal::smoothstep(3.91, 4.04, _e873_ + (0.23 * (_e875_.x - 0.5)));
    metal::float3 _e883_ = c_7_;
    metal::float4 _e890_1 = stone_1_;
    float _e895_ = gravel;
    c_7_ = metal::mix(_e883_, metal::float3(0.553, 0.509, 0.437) * (0.64 + (0.71 * _e890_1.y)), metal::float3(_e895_));
    metal::float3 _e898_1 = c_7_;
    metal::float3 _e899_ = tint_1_;
    return _e898_1 * _e899_.x;
}

metal::float3 roadMoisture(
    metal::float3 normal_3_,
    float exposure_1_,
    float worn_1_,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s,
    thread metal::float3& point_1_,
    thread metal::float2& uv_1_,
    thread int& kind_1_
) {
    metal::float3 normal_4_ = {};
    float exposure_2_ = {};
    float worn_2_ = {};
    float x_5_ = {};
    float water_1_ = {};
    bool paved = {};
    float local_18_ = {};
    float local_19_ = {};
    float local_20_ = {};
    float drainage = {};
    float local_21_ = {};
    float edge_2_ = {};
    float shade = {};
    float wetness = {};
    float film_1_ = {};
    float pool = 0.0;
    metal::float2 basin = {};
    float depth_3_ = {};
    float levelRoad = {};
    float low_3_ = {};
    float gutter = {};
    float wet_2_ = {};
    bool local_25 = {};
    normal_4_ = normal_3_;
    exposure_2_ = exposure_1_;
    worn_2_ = worn_1_;
    metal::float2 _e175_4 = uv_1_;
    x_5_ = metal::abs(_e175_4.x);
    metal::float3 _e179_3 = global.roadFilm;
    water_1_ = _e179_3.x;
    int _e182_3 = kind_1_;
    int _e185_4 = kind_1_;
    if (!((_e182_3 == 5))) {
        local_25 = _e185_4 == 32;
    } else {
        local_25 = true;
    }
    bool _e46 = local_25;
    paved = _e46;
    int _e190_5 = kind_1_;
    if (_e190_5 == 20) {
        local_20_ = 0.39;
    } else {
        int _e194_2 = kind_1_;
        if (_e194_2 == 16) {
            local_19_ = 0.68;
        } else {
            int _e198_2 = kind_1_;
            if (_e198_2 == 29) {
                local_18_ = 0.82;
            } else {
                local_18_ = 1.0;
            }
            float _e204_3 = local_18_;
            local_19_ = _e204_3;
        }
        float _e206_1 = local_19_;
        local_20_ = _e206_1;
    }
    float _e208_4 = local_20_;
    drainage = _e208_4;
    bool _e210_4 = paved;
    if (_e210_4) {
        float _e213_3 = x_5_;
        local_21_ = metal::smoothstep(2.97, 3.72, _e213_3);
    } else {
        local_21_ = 0.0;
    }
    float _e217_3 = local_21_;
    edge_2_ = _e217_3;
    float _e220_3 = exposure_2_;
    shade = 1.0 - metal::clamp(_e220_3, 0.0, 1.0);
    metal::float3 _e226_3 = point_1_;
    float _e84 = noise2_(_e226_3.xz * 0.018, grain_t, grain_s);
    float _e232_1 = water_1_;
    wetness = _e84 + (0.15 * _e232_1);
    float _e236_1 = wetness;
    float _e238_ = shade;
    float _e241_3 = edge_2_;
    float _e245_3 = worn_2_;
    float _e250_3 = water_1_;
    wetness = _e236_1 + ((((0.14 * _e238_) + (0.12 * _e241_3)) - (0.17 * _e245_3)) * (1.0 - (0.77 * _e250_3)));
    float _e257_3 = wetness;
    film_1_ = metal::smoothstep(0.29, 0.69, _e257_3);
    bool _e262_3 = paved;
    if (_e262_3) {
        {
            metal::float2 _e263_3 = uv_1_;
            metal::float3 _e268_2 = point_1_;
            basin = (_e263_3 * metal::float2(0.132, 0.032)) + (_e268_2.zx * 0.0051);
            metal::float2 _e274_4 = basin;
            float _e126 = noise2_(_e274_4, grain_t, grain_s);
            metal::float2 _e277_3 = basin;
            float _e130 = noise2_(_e277_3 * 3.8, grain_t, grain_s);
            float _e284_2 = water_1_;
            depth_3_ = (_e126 + (0.16 * _e130)) + (0.1 * _e284_2);
            metal::float3 _e291_2 = normal_4_;
            levelRoad = 1.0 - metal::smoothstep(0.018, 0.062, metal::length(_e291_2.xz));
            float _e298_4 = worn_2_;
            float _e300_ = x_5_;
            float _e152 = band_2_(_e300_ - 3.31, 0.23, 0.18);
            low_3_ = metal::max(0.79 * _e298_4, _e152);
            float _e308_1 = levelRoad;
            float _e309_2 = low_3_;
            float _e313_1 = water_1_;
            metal::float3 _e317_1 = global.roadFilm;
            float _e323_2 = depth_3_;
            pool = (((_e308_1 * _e309_2) * metal::smoothstep(0.25, 0.72, _e313_1)) * (1.0 - _e317_1.y)) * metal::smoothstep(0.588, 0.71, _e323_2);
            float _e326_4 = x_5_;
            float _e181 = band_2_(_e326_4 - 3.64, 0.084, 0.16);
            float _e333_5 = levelRoad;
            metal::float4 _e336_4 = global.weather;
            gutter = (_e181 * (1.0 - _e333_5)) * _e336_4.x;
            float _e340_1 = film_1_;
            float _e341_1 = pool;
            float _e342_ = gutter;
            film_1_ = metal::max(_e340_1, metal::max(_e341_1, _e342_));
        }
    }
    float _e345_2 = water_1_;
    metal::float3 _e346_2 = global.roadFilm;
    float _e350_4 = global.shelter;
    float _e355_2 = film_1_;
    float _e359_1 = pool;
    wet_2_ = (metal::max(_e345_2, _e346_2.y) * (1.0 - _e350_4)) * ((0.35 + (0.45 * _e355_2)) + (0.2 * _e359_1));
    float _e364_2 = film_1_;
    float _e365_3 = drainage;
    float _e367_1 = pool;
    float _e368_ = wet_2_;
    float _e369_1 = drainage;
    return metal::float3(_e364_2 * _e365_3, _e367_1, _e368_ * _e369_1);
}

float cavity(
    thread metal::float3& localPos_1_
) {
    metal::float3 p_8_ = {};
    float between = {};
    float perch = {};
    float crank = {};
    float neck = {};
    float seams = {};
    float legs = {};
    metal::float3 _e169_4 = localPos_1_;
    p_8_ = _e169_4;
    metal::float3 _e174_ = p_8_;
    between = 1.0 - metal::smoothstep(0.016, 0.135, metal::abs(_e174_.x));
    metal::float3 _e180_3 = p_8_;
    metal::float3 _e187_8 = p_8_;
    perch = metal::dot(_e180_3.yz - metal::float2(0.94, -0.206), _e187_8.yz - metal::float2(0.94, -0.206));
    metal::float3 _e196_1 = p_8_;
    metal::float3 _e202_5 = p_8_;
    crank = metal::dot(_e196_1.yz - metal::float2(0.277, 0.0), _e202_5.yz - metal::float2(0.277, 0.0));
    metal::float3 _e210_5 = p_8_;
    metal::float3 _e216_2 = p_8_;
    neck = metal::dot(_e210_5.yz - metal::float2(1.4, 0.297), _e216_2.yz - metal::float2(1.4, 0.297));
    float _e228_ = perch;
    float _e236_2 = crank;
    float _e245_4 = neck;
    seams = ((0.29 * (1.0 - metal::smoothstep(0.002, 0.029, _e228_))) + (0.19 * (1.0 - metal::smoothstep(0.001, 0.034, _e236_2)))) + (0.26 * (1.0 - metal::smoothstep(0.001, 0.018, _e245_4)));
    metal::float3 _e254_2 = p_8_;
    legs = 1.0 - metal::smoothstep(0.35, 1.2, _e254_2.y);
    float _e260_2 = between;
    float _e262_4 = legs;
    float _e264_2 = seams;
    metal::float3 _e272_2 = p_8_;
    return (1.0 - (_e260_2 * ((0.13 * _e262_4) + _e264_2))) * (0.54 + (0.46 * metal::smoothstep(0.008, 0.116, _e272_2.y)));
}

float microfacet(
    float nh_1_,
    float nv_1_,
    float facing_3_,
    float rough_2_
) {
    float nh_2_ = {};
    float nv_2_ = {};
    float facing_4_ = {};
    float rough_3_ = {};
    float a2_2_ = {};
    float distribution = {};
    float smith = {};
    nh_2_ = nh_1_;
    nv_2_ = nv_1_;
    facing_4_ = facing_3_;
    rough_3_ = rough_2_;
    float _e178_3 = rough_3_;
    float _e12 = sq(_e178_3);
    float _e13 = sq(_e12);
    a2_2_ = metal::max(0.002, _e13);
    float _e183_1 = a2_2_;
    float _e187_9 = a2_2_;
    float _e189_4 = nh_2_;
    float _e19 = sq(_e189_4);
    float _e25 = sq(1.0 - ((1.0 - _e187_9) * _e19));
    distribution = _e183_1 / (3.141593 * _e25);
    float _e198_3 = nv_2_;
    float _e199_3 = a2_2_;
    float _e201_1 = a2_2_;
    float _e203_2 = facing_4_;
    float _e33 = sq(_e203_2);
    float _e209_3 = facing_4_;
    float _e210_6 = a2_2_;
    float _e212_4 = a2_2_;
    float _e214_1 = nv_2_;
    float _e38 = sq(_e214_1);
    smith = 0.5 / ((_e198_3 * metal::sqrt(_e199_3 + ((1.0 - _e201_1) * _e33))) + (_e209_3 * metal::sqrt(_e210_6 + ((1.0 - _e212_4) * _e38))));
    float _e223_2 = distribution;
    float _e224_2 = smith;
    float _e226_4 = facing_4_;
    return (_e223_2 * _e224_2) * _e226_4;
}

metal::float3 rockLight(
    metal::float3 base,
    metal::float3 n_1_,
    metal::float3 v_13_,
    float facing_5_,
    float lit_3_,
    metal::float2 material_1_,
    metal::float3 haze_7_,
    constant Scene& global
) {
    metal::float3 base_1_ = {};
    metal::float3 n_2_ = {};
    metal::float3 v_14_ = {};
    float facing_6_ = {};
    float lit_4_ = {};
    metal::float2 material_2_ = {};
    metal::float3 haze_8_ = {};
    metal::float3 h_4_ = {};
    float nh_3_ = {};
    float nv_3_ = {};
    float rough_4_ = {};
    float fresnel = {};
    float direct_1_ = {};
    float reflectance = {};
    metal::float3 skyLight = {};
    base_1_ = base;
    n_2_ = n_1_;
    v_14_ = v_13_;
    facing_6_ = facing_5_;
    lit_4_ = lit_3_;
    material_2_ = material_1_;
    haze_8_ = haze_7_;
    metal::float3 _e183_2 = global.light;
    metal::float3 _e184_5 = v_14_;
    h_4_ = _e183_2 - _e184_5;
    metal::float3 _e187_10 = h_4_;
    metal::float3 _e189_5 = h_4_;
    metal::float3 _e190_6 = h_4_;
    h_4_ = _e187_10 * metal::rsqrt(metal::max(0.000001, metal::dot(_e189_5, _e190_6)));
    metal::float3 _e195_2 = n_2_;
    metal::float3 _e196_2 = h_4_;
    nh_3_ = metal::clamp(metal::dot(_e195_2, _e196_2), 0.0, 1.0);
    metal::float3 _e202_6 = n_2_;
    metal::float3 _e203_3 = v_14_;
    nv_3_ = metal::clamp(metal::abs(metal::dot(_e202_6, _e203_3)), 0.04, 1.0);
    metal::float2 _e211_2 = material_2_;
    metal::float3 _e214_2 = n_2_;
    metal::float3 _e215_2 = metal::fwidth(_e214_2);
    rough_4_ = metal::min(0.98, _e211_2.x + (0.16 * metal::length(_e215_2)));
    metal::float2 _e221_2 = material_2_;
    metal::float3 _e225_2 = global.light;
    metal::float3 _e226_5 = h_4_;
    fresnel = metal::mix(_e221_2.y, 1.0, metal::pow(1.0 - metal::clamp(metal::dot(_e225_2, _e226_5), 0.0, 1.0), 5.0));
    float _e236_3 = fresnel;
    float _e237_2 = nh_3_;
    float _e238_1 = nv_3_;
    float _e239_2 = facing_6_;
    float _e240_1 = rough_4_;
    float _e79 = microfacet(_e237_2, _e238_1, _e239_2, _e240_1);
    direct_1_ = _e236_3 * _e79;
    metal::float2 _e244_2 = material_2_;
    metal::float2 _e246_1 = material_2_;
    float _e249_4 = rough_4_;
    float _e253_2 = nv_3_;
    reflectance = metal::mix(_e244_2.y, metal::max(_e246_1.y, 1.0 - _e249_4), metal::pow(1.0 - _e253_2, 5.0));
    metal::float3 _e259_4 = global.fill;
    metal::float3 _e260_3 = haze_8_;
    metal::float3 _e262_5 = v_14_;
    metal::float3 _e263_4 = n_2_;
    skyLight = metal::mix(_e259_4, _e260_3, metal::float3(metal::max(0.0, metal::reflect(_e262_5, _e263_4).y)));
    metal::float3 _e270_4 = base_1_;
    float _e272_3 = reflectance;
    metal::float3 _e275_4 = skyLight;
    float _e276_3 = reflectance;
    metal::float3 _e279_3 = global.beam;
    float _e280_3 = lit_4_;
    float _e283_5 = direct_1_;
    return ((_e270_4 * (1.0 - _e272_3)) + (_e275_4 * _e276_3)) + ((_e279_3 * _e280_3) * metal::min(0.88, _e283_5));
}

metal::float3 lacquer(
    metal::float3 base_2_,
    metal::float3 n_3_,
    metal::float3 v_15_,
    float facing_7_,
    float lit_5_,
    metal::float3 haze_9_,
    constant Draw& draw,
    device type_12 const& actors,
    thread uint& actorVarying_1_,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::texture2d<float, metal::access::sample> ridge_t,
    metal::sampler ridge_s,
    thread metal::float3& tint_1_,
    thread metal::float3& localPos_1_,
    thread metal::float2& uv_1_,
    thread int& kind_1_,
    constant _mslBufferSizes& _buffer_sizes
) {
    metal::float3 base_3_ = {};
    metal::float3 n_4_ = {};
    metal::float3 v_16_ = {};
    float facing_8_ = {};
    float lit_6_ = {};
    metal::float3 haze_10_ = {};
    bool lens = {};
    bool metal_ = {};
    bool carbon = {};
    bool frame = {};
    bool flake = {};
    bool laminate = {};
    float local_22_ = {};
    float local_23_ = {};
    float local_24_ = {};
    float local_25_ = {};
    float local_26_ = {};
    float rough_5_ = {};
    float roughAA = {};
    float nv_4_ = {};
    float local_27_ = {};
    float coat = {};
    float local_28_ = {};
    float local_29_ = {};
    float local_30_ = {};
    float local_31_ = {};
    float local_32_ = {};
    float f0_ = {};
    float edge_3_ = {};
    float fresnel_1_ = {};
    metal::float3 h_5_ = {};
    float nh_4_ = {};
    float glint_1_ = {};
    float polish = {};
    metal::float3 reflected = {};
    metal::float3 bounce = {};
    metal::float2 q_9_ = {};
    metal::float2 twill = {};
    float resolve = {};
    float warp = {};
    float fibres = {};
    metal::float2 tex = {};
    float detail = {};
    bool local_26 = {};
    bool local_27 = {};
    bool local_28 = {};
    bool local_29 = {};
    base_3_ = base_2_;
    n_4_ = n_3_;
    v_16_ = v_15_;
    facing_8_ = facing_7_;
    lit_6_ = lit_5_;
    haze_10_ = haze_9_;
    int _e181_9 = kind_1_;
    lens = _e181_9 == 42;
    int _e185_5 = kind_1_;
    int _e188_7 = kind_1_;
    if (!((_e185_5 == 43))) {
        local_26 = _e188_7 == 36;
    } else {
        local_26 = true;
    }
    bool _e65 = local_26;
    metal_ = _e65;
    int _e193_5 = kind_1_;
    carbon = _e193_5 == 44;
    int _e197_3 = kind_1_;
    metal::float2 _e200_4 = uv_1_;
    if (_e197_3 == 46) {
        local_27 = _e200_4.y < 0.5;
    } else {
        local_27 = false;
    }
    bool _e82 = local_27;
    frame = _e82;
    bool _e206_2 = frame;
    uint _e85 = actorSlot(draw, actorVarying_1_);
    metal::float2 _e207_2 = actors[_e85].finish;
    if (_e206_2) {
        local_28 = _e207_2.y == 1.0;
    } else {
        local_28 = false;
    }
    bool _e95 = local_28;
    flake = _e95;
    bool _e213_4 = frame;
    uint _e98 = actorSlot(draw, actorVarying_1_);
    metal::float2 _e214_3 = actors[_e98].finish;
    if (_e213_4) {
        local_29 = _e214_3.y == 2.0;
    } else {
        local_29 = false;
    }
    bool _e108 = local_29;
    laminate = _e108;
    bool _e220_4 = lens;
    if (_e220_4) {
        local_26_ = 0.088;
    } else {
        bool _e222_2 = metal_;
        if (_e222_2) {
            local_25_ = 0.27;
        } else {
            bool _e224_3 = carbon;
            if (_e224_3) {
                local_24_ = 0.33;
            } else {
                int _e226_6 = kind_1_;
                if (_e226_6 == 46) {
                    bool _e229_5 = flake;
                    if (_e229_5) {
                        local_22_ = 0.195;
                    } else {
                        local_22_ = 0.14;
                    }
                    float _e233_3 = local_22_;
                    uint _e124 = actorSlot(draw, actorVarying_1_);
                    metal::float2 _e235_3 = actors[_e124].finish;
                    local_23_ = _e233_3 + (0.255 * _e235_3.x);
                } else {
                    local_23_ = 0.22;
                }
                float _e241_4 = local_23_;
                local_24_ = _e241_4;
            }
            float _e243_3 = local_24_;
            local_25_ = _e243_3;
        }
        float _e245_5 = local_25_;
        local_26_ = _e245_5;
    }
    float _e247_2 = local_26_;
    rough_5_ = _e247_2;
    metal::float3 _e249_5 = n_4_;
    metal::float3 _e250_4 = metal::fwidth(_e249_5);
    roughAA = metal::clamp(metal::length(_e250_4) * 0.12, 0.0, 0.24);
    float _e259_5 = rough_5_;
    float _e260_4 = roughAA;
    rough_5_ = metal::min(0.95, _e259_5 + _e260_4);
    metal::float3 _e263_5 = n_4_;
    metal::float3 _e264_3 = v_16_;
    nv_4_ = metal::clamp(metal::abs(metal::dot(_e263_5, _e264_3)), 0.04, 1.0);
    int _e271_3 = kind_1_;
    if (_e271_3 == 46) {
        uint _e162 = actorSlot(draw, actorVarying_1_);
        metal::float2 _e275_5 = actors[_e162].finish;
        local_27_ = 1.0 - (_e275_5.x * 0.33);
    } else {
        local_27_ = 1.0;
    }
    float _e282_2 = local_27_;
    coat = _e282_2;
    bool _e284_3 = lens;
    if (_e284_3) {
        local_32_ = 0.4;
    } else {
        bool _e286_5 = metal_;
        if (_e286_5) {
            local_31_ = 0.62;
        } else {
            bool _e288_1 = carbon;
            if (_e288_1) {
                local_30_ = 0.052;
            } else {
                bool _e290_3 = flake;
                if (_e290_3) {
                    local_29_ = 0.36;
                } else {
                    bool _e292_3 = laminate;
                    if (_e292_3) {
                        local_28_ = 0.065;
                    } else {
                        local_28_ = 0.04;
                    }
                    float _e296_1 = local_28_;
                    local_29_ = _e296_1;
                }
                float _e298_5 = local_29_;
                local_30_ = _e298_5;
            }
            float _e300_1 = local_30_;
            local_31_ = _e300_1;
        }
        float _e302_1 = local_31_;
        local_32_ = _e302_1;
    }
    float _e304_4 = local_32_;
    f0_ = _e304_4;
    float _e307_ = nv_4_;
    edge_3_ = metal::pow(1.0 - _e307_, 5.0);
    float _e312_2 = f0_;
    float _e314_3 = edge_3_;
    fresnel_1_ = metal::mix(_e312_2, 1.0, _e314_3);
    metal::float3 _e317_2 = global.light;
    metal::float3 _e318_3 = v_16_;
    h_5_ = _e317_2 - _e318_3;
    metal::float3 _e321_5 = h_5_;
    metal::float3 _e323_3 = h_5_;
    metal::float3 _e324_2 = h_5_;
    h_5_ = _e321_5 * metal::rsqrt(metal::max(0.000001, metal::dot(_e323_3, _e324_2)));
    metal::float3 _e329_3 = n_4_;
    metal::float3 _e330_1 = h_5_;
    nh_4_ = metal::clamp(metal::dot(_e329_3, _e330_1), 0.0, 1.0);
    float _e337_2 = nh_4_;
    float _e338_ = nv_4_;
    float _e339_2 = facing_8_;
    float _e340_2 = rough_5_;
    float _e221 = microfacet(_e337_2, _e338_, _e339_2, _e340_2);
    float _e342_1 = fresnel_1_;
    glint_1_ = metal::min(1.3, _e221 * _e342_1);
    float _e347_1 = rough_5_;
    float _e351_1 = coat;
    polish = (1.0 - (_e347_1 * 0.81)) * _e351_1;
    metal::float3 _e354_2 = v_16_;
    metal::float3 _e355_3 = n_4_;
    float _e357_4 = rough_5_;
    metal::float3 _e358_ = haze_10_;
    metal::float3 _e238 = environment(metal::reflect(_e354_2, _e355_3), _e357_4, _e358_, global, grain_t, ridge_t, ridge_s);
    reflected = _e238;
    metal::float3 _e361_1 = reflected;
    float _e362_2 = fresnel_1_;
    float _e365_4 = polish;
    bounce = (_e361_1 * metal::sqrt(_e362_2)) * _e365_4;
    bool _e368_1 = lens;
    if (_e368_1) {
        metal::float3 _e369_2 = bounce;
        metal::float3 _e370_1 = tint_1_;
        float _e378_2 = edge_3_;
        bounce = _e369_2 * metal::mix(_e370_1 + metal::float3(0.41), metal::float3(0.32, 1.16, 1.4), metal::float3(_e378_2));
    }
    bool _e382_ = flake;
    if (_e382_) {
        {
            metal::float3 _e383_1 = bounce;
            metal::float3 _e386_ = tint_1_;
            float _e392_2 = edge_3_;
            bounce = _e383_1 * metal::mix(metal::float3(0.24) + (1.04 * _e386_), metal::float3(1.0), metal::float3(_e392_2));
            metal::float3 _e396_1 = base_3_;
            float _e400_1 = nv_4_;
            base_3_ = _e396_1 * (1.0 + (0.13 * (1.0 - _e400_1)));
        }
    } else {
        bool _e405_2 = laminate;
        if (_e405_2) {
            {
                metal::float3 _e406_ = localPos_1_;
                metal::float3 _e408_3 = localPos_1_;
                q_9_ = _e406_.yz + (_e408_3.x * metal::float2(0.77, -0.64));
                metal::float2 _e417_2 = q_9_;
                metal::float2 _e419_1 = q_9_;
                metal::float2 _e422_1 = q_9_;
                metal::float2 _e424_2 = q_9_;
                twill = metal::float2(_e417_2.x + _e419_1.y, _e422_1.x - _e424_2.y) * 94.0;
                metal::float2 _e434_1 = twill;
                metal::float2 _e435_ = metal::fwidth(_e434_1);
                resolve = 1.0 - metal::smoothstep(0.14, 0.69, metal::length(_e435_));
                metal::float2 _e440_1 = twill;
                metal::float2 _e445_1 = twill;
                warp = metal::sin(_e440_1.x * 6.283) + metal::sin(_e445_1.y * 6.283);
                float _e457_2 = warp;
                fibres = metal::mix(0.73, 1.27, metal::smoothstep(-0.28, 0.28, _e457_2));
                metal::float3 _e465_ = base_3_;
                float _e470_1 = fibres;
                float _e471_ = resolve;
                base_3_ = (metal::float3(0.042, 0.051, 0.069) + (_e465_ * 0.13)) * metal::mix(1.0, _e470_1, _e471_);
                metal::float3 _e474_2 = bounce;
                float _e477_ = resolve;
                float _e479_2 = warp;
                bounce = _e474_2 * (0.79 + ((0.21 * _e477_) * _e479_2));
            }
        } else {
            bool _e483_ = carbon;
            if (_e483_) {
                {
                    metal::float3 _e484_3 = localPos_1_;
                    metal::float3 _e490_1 = localPos_1_;
                    tex = (_e484_3.xy + (metal::float2(0.53, -0.71) * _e490_1.z)) * 590.0;
                    metal::float2 _e500_ = tex;
                    metal::float2 _e501_2 = metal::fwidth(_e500_);
                    detail = 1.0 - metal::smoothstep(0.26, 2.74, metal::length(_e501_2));
                    metal::float3 _e506_1 = base_3_;
                    float _e509_1 = detail;
                    metal::float2 _e511_ = tex;
                    metal::float2 _e513_2 = tex;
                    metal::float2 _e518_ = tex;
                    metal::float2 _e520_ = tex;
                    base_3_ = _e506_1 * (1.0 + (((0.19 * _e509_1) * metal::sin(_e511_.x + _e513_2.y)) * metal::sin(_e518_.x - _e520_.y)));
                }
            }
        }
    }
    metal::float3 _e527_1 = base_3_;
    float _e529_2 = fresnel_1_;
    float _e530_1 = polish;
    metal::float3 _e534_3 = bounce;
    metal::float3 _e536_1 = global.glow;
    float _e537_ = lit_6_;
    float _e539_3 = glint_1_;
    float _e541_ = polish;
    return ((_e527_1 * (1.0 - (_e529_2 * _e530_1))) + _e534_3) + (((_e536_1 * _e537_) * _e539_3) * _e541_);
}

void main_1_(
    constant Draw& draw,
    device type_12 const& actors,
    thread uint& actorVarying_1_,
    constant Scene& global,
    metal::texture2d<float, metal::access::sample> grain_t,
    metal::sampler grain_s,
    metal::texture2d<float, metal::access::sample> forest_t,
    metal::sampler forest_s,
    metal::texture2d<float, metal::access::sample> ridge_t,
    metal::sampler ridge_s,
    metal::depth2d<float, metal::access::sample> occlusion_t,
    metal::sampler occlusion_s,
    thread metal::float3& point_1_,
    thread metal::float3& N_1_,
    thread metal::float3& tint_1_,
    thread metal::float3& localPos_1_,
    thread metal::float2& uv_1_,
    thread int& kind_1_,
    thread metal::float4& pixel,
    constant _mslBufferSizes& _buffer_sizes
) {
    metal::float3 v_17_ = {};
    float d_10_ = {};
    float sun_6_ = {};
    metal::float3 haze_11_ = {};
    float marine = {};
    metal::float3 air = {};
    metal::float3 q_10_ = {};
    float along_1_ = {};
    float crossRoad = {};
    float reach_2_ = {};
    float radius_3_ = {};
    float height = {};
    float radius_4_ = {};
    float axle = {};
    float tyre = {};
    float ambient = {};
    float streak_1_ = {};
    float spread = {};
    float density_2_ = {};
    float alpha = {};
    float alpha_1_ = {};
    float cloud = {};
    float blanket = {};
    float sunlight = {};
    metal::float3 c_8_ = {};
    metal::float4 leaf = {};
    float scatter_1_ = {};
    float frost = {};
    float across_2_ = {};
    float key_1_ = {};
    float frostLine = {};
    metal::float2 wall_3_ = {};
    float macro = {};
    float grainy = {};
    float fault = {};
    float grains = {};
    float ledge = {};
    float bounce_1_ = {};
    metal::float2 flow = {};
    float n_5_ = {};
    float magma = {};
    float veins = {};
    float breakup = {};
    float heat = {};
    float ink_1_ = {};
    bool selected = {};
    metal::float3 local_33_ = {};
    metal::float3 panel = {};
    metal::float3 local_34_ = {};
    metal::float3 text = {};
    float foam = {};
    metal::float3 n_6_ = {};
    float dotL = {};
    float facing_9_ = {};
    float local_35_ = {};
    float lit_7_ = {};
    float fresnel_2_ = {};
    float spec = {};
    float worn_3_ = 0.0;
    metal::float2 material_3_ = metal::float2(0.94, 0.03);
    float drift_3_ = {};
    float level = {};
    float cover = {};
    metal::float2 block = {};
    float blur_2_ = {};
    metal::float2 edge_4_ = {};
    float joint = {};
    float stone_2_ = {};
    metal::float3 paving = {};
    float border = {};
    metal::float4 grit_3_ = {};
    float track = {};
    float y_2_ = {};
    metal::float2 wood = {};
    float grainWidth = {};
    float joint_1_ = {};
    float strip_1_ = {};
    metal::float2 tiles = {};
    float lines = {};
    metal::float2 tile = {};
    metal::float2 block_1_ = {};
    float blur_3_ = {};
    float chip = {};
    metal::float2 joint_2_ = {};
    float seam_1_ = {};
    metal::float2 rock = {};
    metal::float4 grainRock = {};
    metal::float4 grit_4_ = {};
    float cleft = {};
    metal::float3 bare = {};
    float sandstone = {};
    float h_6_ = {};
    float bed_1_ = {};
    float thin = {};
    metal::float3 tone = {};
    float wall_4_ = {};
    float varnish = {};
    float adhesion = {};
    float cap = {};
    float damp_1_ = {};
    float link = {};
    float style_1_ = {};
    float diagonal = {};
    float chevron = {};
    metal::float3 ink_2_ = {};
    float tip = {};
    metal::float3 indirect = {};
    float diffuse = {};
    float gloss = {};
    bool roadway = {};
    metal::float3 moisture = {};
    float filmWater = {};
    float pool_1_ = {};
    float wet_3_ = {};
    metal::float3 r_4_ = {};
    metal::float3 reflection_2_ = {};
    metal::float2 ripple = {};
    metal::float2 q_11_ = {};
    metal::float3 reflected_1_ = {};
    float clouds_2_ = {};
    metal::float2 frostUV = {};
    float frost_1_ = {};
    float crust_1_ = {};
    float alpha_2_ = {};
    float nh_5_ = {};
    float nv_5_ = {};
    float ggx = {};
    float smith_1_ = {};
    float layer_1_ = {};
    float drift_4_ = {};
    float local_36_ = {};
    float bank_1_ = {};
    metal::float2 delta = {};
    float along_2_ = {};
    float across_3_ = {};
    float axle_1_ = {};
    float contact = {};
    float ambient_1_ = {};
    metal::float2 lamp = {};
    metal::float2 ray_3_ = {};
    float t_4_ = {};
    metal::float2 shift = {};
    metal::float2 axis_1_ = {};
    float behind = {};
    float spread_1_ = {};
    float width_1_ = {};
    float streak_2_ = {};
    float strength = {};
    float night_1_ = {};
    float cone = {};
    float flame = {};
    float radius_5_ = {};
    float edge_5_ = {};
    float handle = {};
    float cup = {};
    float base_4_ = {};
    float steam_1_ = {};
    float ink_3_ = {};
    float white = {};
    metal::float2 tile_1_ = {};
    metal::float2 cell_1_ = {};
    metal::float2 f_1_ = {};
    metal::float4 seed = {};
    metal::float2 aa_6_ = {};
    float mullion = {};
    float spandrel = {};
    float pane = {};
    metal::float3 along_3_ = {};
    metal::float3 gn = {};
    metal::float3 r_5_ = {};
    float fr = {};
    metal::float3 reflection_3_ = {};
    float blind = {};
    metal::float3 room = {};
    float enabled = {};
    metal::float3 glass = {};
    metal::float3 frame_1_ = {};
    metal::float3 r_6_ = {};
    metal::float3 glass_1_ = {};
    metal::float2 grid = {};
    float width_2_ = {};
    float hole = {};
    float blend = {};
    float pitch = {};
    float ridge_1_ = {};
    float seam_2_ = {};
    float contrast = {};
    float tread = {};
    float motion = {};
    float moving = {};
    float local_37_ = {};
    float local_38_ = {};
    float wisp_1_ = {};
    float detail_1_ = {};
    float edge_6_ = {};
    float local_39_ = {};
    float fibre = {};
    float weave = {};
    float crease_1_ = {};
    float tension = {};
    float fold = {};
    float filtered = {};
    metal::float2 offset = {};
    float r_7_ = {};
    float phase_1_ = {};
    float bend = {};
    float angle = {};
    float across_4_ = {};
    float rock_1_ = {};
    float channel = {};
    float width_3_ = {};
    float hot = {};
    float split = {};
    float margin = {};
    float rim_2_ = {};
    float vein = {};
    float core = {};
    float heat_1_ = {};
    float spread_2_ = {};
    metal::float2 delta_1_ = {};
    float side_1_ = {};
    float facing_10_ = {};
    float warm = {};
    float veil_1_ = {};
    float lit_8_ = {};
    float air_1_ = {};
    float valleyMist = {};
    float fog = {};
    float into = {};
    float veil_2_ = {};
    float h_7_ = {};
    metal::float2 q_12_ = {};
    float top = {};
    float density_3_ = {};
    metal::float3 cap_1_ = {};
    bool local_30 = {};
    bool local_31 = {};
    bool local_32 = {};
    bool local_33 = {};
    bool local_34 = {};
    bool local_35 = {};
    bool local_36 = {};
    bool local_37 = {};
    bool local_38 = {};
    bool local_39 = {};
    bool local_40 = {};
    bool local_41 = {};
    bool local_42 = {};
    bool local_43 = {};
    bool local_44 = {};
    bool local_45 = {};
    bool local_46 = {};
    bool local_47 = {};
    bool local_48 = {};
    bool local_49 = {};
    bool local_50 = {};
    bool local_51 = {};
    bool local_52 = {};
    bool local_53 = {};
    bool local_54 = {};
    bool local_55 = {};
    bool local_56 = {};
    bool local_57 = {};
    bool local_58 = {};
    bool local_59 = {};
    bool local_60 = {};
    bool local_61 = {};
    bool local_62 = {};
    bool local_63 = {};
    bool local_64 = {};
    bool local_65 = {};
    bool local_66 = {};
    bool local_67 = {};
    bool local_68 = {};
    bool local_69 = {};
    bool local_70 = {};
    bool local_71 = {};
    bool local_72 = {};
    bool local_73 = {};
    bool local_74 = {};
    bool local_75 = {};
    bool local_76 = {};
    bool local_77 = {};
    bool local_78 = {};
    bool local_79 = {};
    bool local_80 = {};
    bool local_81 = {};
    bool local_82 = {};
    bool local_83 = {};
    bool local_84 = {};
    bool local_85 = {};
    bool local_86 = {};
    bool local_87 = {};
    bool local_88 = {};
    metal::float3 _e169_5 = point_1_;
    metal::float3 _e170_4 = global.eye;
    v_17_ = _e169_5 - _e170_4;
    metal::float3 _e173_2 = v_17_;
    d_10_ = metal::length(_e173_2);
    metal::float3 _e176_5 = v_17_;
    float _e178_4 = d_10_;
    v_17_ = _e176_5 / metal::float3(metal::max(0.0001, _e178_4));
    metal::float3 _e183_3 = v_17_;
    metal::float3 _e184_6 = global.light;
    sun_6_ = metal::max(0.0, metal::dot(_e183_3, _e184_6));
    metal::float3 _e188_8 = global.horizon;
    metal::float3 _e189_6 = global.glow;
    float _e190_7 = sun_6_;
    haze_11_ = metal::mix(_e188_8, _e189_6, metal::float3(metal::pow(_e190_7, 5.0) * 0.64));
    metal::float3 _e198_4 = haze_11_;
    metal::float3 _e204_4 = global.fill;
    metal::float4 _e208_5 = global.weather;
    haze_11_ = metal::mix(_e198_4, metal::float3(0.57, 0.63, 0.68) * (metal::float3(0.43) + _e204_4), metal::float3(_e208_5.y * 0.73));
    float _e214_4 = global.seaAir;
    float _e217_4 = d_10_;
    marine = _e214_4 * metal::smoothstep(175.0, 950.0, _e217_4);
    int _e221_3 = kind_1_;
    float _e224_4 = marine;
    if (!((_e221_3 == 1))) {
        local_30 = _e224_4 >= 1.0;
    } else {
        local_30 = true;
    }
    bool _e312 = local_30;
    if (_e312) {
        {
            metal::float3 _e228_1 = v_17_;
            float _e229_6 = sun_6_;
            metal::float3 _e230_3 = haze_11_;
            metal::float3 _e316 = skyColour(_e228_1, _e229_6, _e230_3, global, grain_t, grain_s);
            air = _e316;
            metal::float3 _e233_4 = air;
            metal::float3 _e234_4 = v_17_;
            float _e236_4 = sun_6_;
            metal::float3 _e321 = shafts(_e234_4, 29.0, _e236_4, global, occlusion_t, occlusion_s);
            air = _e233_4 + _e321;
            metal::float3 _e239_3 = air;
            metal::float3 _e240_2 = v_17_;
            metal::float3 _e326 = plume(_e239_3, _e240_2, 30000.0, global, grain_t, grain_s);
            metal::float3 _e327 = film(_e326, global);
            pixel = metal::float4(_e327.x, _e327.y, _e327.z, 1.0);
            return;
        }
    }
    metal::float4 _e249_6 = global.bore;
    int _e253_3 = kind_1_;
    int _e256_1 = kind_1_;
    int _e260_5 = kind_1_;
    metal::float3 _e265_4 = point_1_;
    metal::float4 _e267_4 = global.bore;
    if (_e249_6.w > 0.0) {
        if (!((_e253_3 == 3))) {
            local_32 = _e256_1 == 4;
        } else {
            local_32 = true;
        }
        bool _e361 = local_32;
        if (!(_e361)) {
            local_33 = _e260_5 == 69;
        } else {
            local_33 = true;
        }
        bool _e368 = local_33;
        local_31 = _e368;
    } else {
        local_31 = false;
    }
    bool _e370 = local_31;
    if (_e370) {
        local_34 = metal::abs(_e265_4.y - _e267_4.y) < 60.0;
    } else {
        local_34 = false;
    }
    bool _e380 = local_34;
    if (_e380) {
        {
            metal::float3 _e274_5 = point_1_;
            metal::float4 _e275_6 = global.bore;
            q_10_ = _e274_5 - _e275_6.xyz;
            metal::float3 _e279_4 = q_10_;
            metal::float3 _e281_3 = global.boreAxis;
            along_1_ = metal::dot(_e279_4.xz, _e281_3.xz);
            metal::float3 _e285_2 = q_10_;
            metal::float3 _e287_2 = global.boreAxis;
            metal::float3 _e290_4 = global.boreAxis;
            crossRoad = metal::abs(metal::dot(_e285_2.xz, metal::float2(-(_e287_2.z), _e290_4.x)));
            metal::float4 _e296_2 = global.bore;
            float _e298_6 = along_1_;
            reach_2_ = _e296_2.w - metal::abs(_e298_6);
            float _e306_4 = reach_2_;
            radius_3_ = metal::mix(6.0, 22.0, metal::smoothstep(45.0, 115.0, _e306_4));
            metal::float3 _e310_1 = q_10_;
            float _e312_3 = along_1_;
            metal::float3 _e313_2 = global.boreAxis;
            height = _e310_1.y - (_e312_3 * _e313_2.y);
            int _e318_4 = kind_1_;
            float _e321_6 = d_10_;
            float _e325_2 = crossRoad;
            float _e329_4 = reach_2_;
            if (_e318_4 == 69) {
                local_35 = _e321_6 < 96.0;
            } else {
                local_35 = false;
            }
            bool _e444 = local_35;
            if (_e444) {
                local_36 = _e325_2 < 32.0;
            } else {
                local_36 = false;
            }
            bool _e450 = local_36;
            if (_e450) {
                local_37 = _e329_4 > -30.0;
            } else {
                local_37 = false;
            }
            bool _e456 = local_37;
            if (_e456) {
                metal::discard_fragment();
            }
            float _e334_ = reach_2_;
            float _e337_3 = height;
            float _e342_2 = crossRoad;
            float _e460 = sq(_e342_2);
            float _e345_3 = height;
            float _e466 = sq(metal::max(0.0, _e345_3 - 2.4));
            float _e351_2 = radius_3_;
            float _e468 = sq(_e351_2);
            if (_e334_ > 0.0) {
                local_38 = _e337_3 > -2.0;
            } else {
                local_38 = false;
            }
            bool _e476 = local_38;
            if (_e476) {
                local_39 = (_e460 + _e466) < _e468;
            } else {
                local_39 = false;
            }
            bool _e482 = local_39;
            if (_e482) {
                metal::discard_fragment();
            }
        }
    }
    int _e355_4 = kind_1_;
    if (_e355_4 == 70) {
        {
            metal::float2 _e358_1 = uv_1_;
            metal::float2 _e359_2 = uv_1_;
            radius_4_ = metal::dot(_e358_1, _e359_2);
            float _e362_3 = radius_4_;
            if (_e362_3 > 1.0) {
                metal::discard_fragment();
            }
            metal::float3 _e365_5 = tint_1_;
            float _e368_2 = radius_4_;
            metal::float3 _e503 = film(_e365_5 * (1.45 - (0.72 * _e368_2)), global);
            pixel = metal::float4(_e503.x, _e503.y, _e503.z, 1.0);
            return;
        }
    }
    int _e378_3 = kind_1_;
    if (_e378_3 == 60) {
        {
            metal::float2 _e381_2 = uv_1_;
            metal::float2 _e386_1 = uv_1_;
            axle = metal::min(metal::abs(_e381_2.y + 0.428), metal::abs(_e386_1.y - 0.582));
            metal::float2 _e396_2 = uv_1_;
            float _e532 = sq(_e396_2.x * 9.0);
            float _e401_1 = axle;
            float _e536 = sq(_e401_1 * 5.3);
            tyre = 1.0 - metal::smoothstep(0.0, 1.0, _e532 + _e536);
            metal::float2 _e412_1 = uv_1_;
            float _e548 = sq(_e412_1.x * 1.85);
            metal::float2 _e417_3 = uv_1_;
            float _e554 = sq(_e417_3.y * 0.83);
            ambient = 1.0 - metal::smoothstep(0.0, 1.0, _e548 + _e554);
            metal::float3 _e429_3 = tint_1_;
            float _e432_1 = ambient;
            float _e435_1 = tyre;
            pixel = metal::float4(0.026, 0.043, 0.082, _e429_3.x * ((0.19 * _e432_1) + (0.49 * _e435_1)));
            return;
        }
    }
    int _e440_2 = kind_1_;
    if (_e440_2 == 61) {
        {
            metal::float2 _e446_ = uv_1_;
            metal::float2 _e449_1 = uv_1_;
            streak_1_ = 1.0 - metal::smoothstep(0.0, 1.0, metal::abs(_e446_.x) + metal::abs(_e449_1.y));
            metal::float3 _e458_2 = point_1_;
            float _e600 = noise2_(_e458_2.xz * 0.19, grain_t, grain_s);
            spread = metal::smoothstep(0.14, 0.86, _e600);
            metal::float3 _e468_1 = tint_1_;
            float _e470_2 = streak_1_;
            float _e472_2 = spread;
            float _e476_ = global.twilight;
            pixel = metal::float4(0.95, 0.12, 0.031, ((_e468_1.x * _e470_2) * _e472_2) * (0.24 + (0.44 * _e476_)));
            return;
        }
    }
    int _e481_1 = kind_1_;
    if (_e481_1 == 52) {
        {
            metal::float2 _e487_1 = uv_1_;
            metal::float2 _e488_ = uv_1_;
            density_2_ = 1.0 - metal::smoothstep(0.0, 1.0, metal::dot(_e487_1, _e488_));
            metal::float3 _e494_2 = global.fill;
            metal::float3 _e497_1 = global.glow;
            metal::float3 _e649 = film((0.72 * _e494_2) + (0.36 * _e497_1), global);
            metal::float3 _e502_1 = tint_1_;
            float _e505_1 = density_2_;
            float _e653 = actorFade(draw, actors, actorVarying_1_, _buffer_sizes);
            pixel = metal::float4(_e649.x, _e649.y, _e649.z, ((0.19 * _e502_1.x) * _e505_1) * _e653);
            return;
        }
    }
    int _e513_3 = kind_1_;
    if (_e513_3 == 31) {
        {
            metal::float3 _e516_1 = tint_1_;
            metal::float3 _e518_1 = global.roadFilm;
            metal::float2 _e524_ = uv_1_;
            metal::float2 _e525_ = uv_1_;
            alpha = (_e516_1.x * _e518_1.x) * (1.0 - metal::smoothstep(0.04, 1.0, metal::dot(_e524_, _e525_)));
            metal::float3 _e532_ = global.fill;
            metal::float3 _e535_2 = global.glow;
            metal::float3 _e698 = film((0.68 * _e532_) + (0.4 * _e535_2), global);
            float _e539_4 = alpha;
            float _e700 = actorFade(draw, actors, actorVarying_1_, _buffer_sizes);
            pixel = metal::float4(_e698.x, _e698.y, _e698.z, (_e539_4 * 0.48) * _e700);
            return;
        }
    }
    int _e548_2 = kind_1_;
    if (_e548_2 == 7) {
        {
            metal::float2 _e554_2 = uv_1_;
            metal::float2 _e555_1 = uv_1_;
            alpha_1_ = 1.0 - metal::smoothstep(0.04, 1.0, metal::dot(_e554_2, _e555_1));
            metal::float3 _e560_3 = tint_1_;
            if (_e560_3.y > 0.5) {
                {
                    metal::float4 _e564_1 = global.weather;
                    float _e566_ = global.front;
                    metal::float4 _e569_ = global.weather;
                    cloud = metal::max(_e564_1.x, metal::max(_e566_ * 0.72, _e569_.y * 0.61));
                    float _e576_ = alpha_1_;
                    float _e579_1 = d_10_;
                    float _e748 = visibility(_e579_1, 0.5, global, occlusion_t, occlusion_s, point_1_);
                    float _e588_ = cloud;
                    alpha_1_ = _e576_ * ((0.23 + (0.77 * _e748)) * (1.0 - (0.87 * metal::smoothstep(0.06, 0.97, _e588_))));
                }
            }
            float _e597_ = alpha_1_;
            metal::float3 _e598_1 = tint_1_;
            float _e603_1 = global.twilight;
            float _e769 = actorFade(draw, actors, actorVarying_1_, _buffer_sizes);
            pixel = metal::float4(0.026, 0.043, 0.082, ((_e597_ * _e598_1.x) * (1.0 - (0.32 * _e603_1))) * _e769);
            return;
        }
    }
    metal::float3 _e610_1 = point_1_;
    metal::float3 _e611_2 = global.light;
    metal::float2 _e788 = cloudUV(_e610_1, _e611_2, global);
    float _e789 = cloudCover(_e788, global, grain_t, grain_s);
    blanket = _e789;
    float _e618_2 = global.front;
    float _e623_1 = blanket;
    sunlight = 1.0 - ((0.36 + (0.14 * _e618_2)) * metal::smoothstep(0.45, 0.66, _e623_1));
    float _e628_3 = sunlight;
    float _e631_ = global.shelter;
    float _e636_1 = d_10_;
    sunlight = _e628_3 * (1.0 - ((0.8 * _e631_) * (1.0 - metal::smoothstep(4.0, 54.0, _e636_1))));
    metal::float3 _e642_ = tint_1_;
    c_8_ = _e642_;
    int _e644_1 = kind_1_;
    if (_e644_1 == 2) {
        {
            metal::float3 _e647_1 = v_17_;
            float _e648_ = d_10_;
            metal::float3 _e649_1 = haze_11_;
            metal::float3 _e829 = lake(_e647_1, _e648_, _e649_1, global, grain_t, grain_s, ridge_t, ridge_s, point_1_);
            c_8_ = _e829;
        }
    } else {
        int _e651_2 = kind_1_;
        if (_e651_2 == 6) {
            {
                metal::float2 _e654_ = uv_1_;
                metal::float4 _e657_1 = forest_t.sample(forest_s, _e654_, metal::bias(-0.53));
                leaf = _e657_1;
                metal::float4 _e659_1 = leaf;
                if (_e659_1.w < 0.44) {
                    metal::discard_fragment();
                }
                float _e665_2 = sun_6_;
                metal::float3 _e669_1 = N_1_;
                scatter_1_ = (0.61 + (0.43 * _e665_2)) + (0.23 * _e669_1.y);
                metal::float3 _e676_1 = N_1_;
                metal::float3 _e683_1 = global.roadFilm;
                frost = metal::smoothstep(0.3, 0.92, _e676_1.y) * (1.0 - metal::smoothstep(-1.0, 3.0, _e683_1.z));
                metal::float4 _e689_1 = leaf;
                metal::float3 _e691_ = tint_1_;
                metal::float3 _e693_ = global.fill;
                metal::float3 _e696_1 = global.beam;
                float _e697_ = scatter_1_;
                float _e699_ = sunlight;
                metal::float4 _e704_ = leaf;
                c_8_ = ((_e689_1.xyz * _e691_) * ((_e693_ * 0.82) + ((_e696_1 * _e697_) * _e699_))) / metal::float3(metal::max(0.51, _e704_.w));
                metal::float2 _e709_ = uv_1_;
                across_2_ = (metal::fract(_e709_.x * 4.0) - 0.5) * 2.0;
                metal::float3 _e719_1 = global.light;
                metal::float3 _e721_1 = v_17_;
                metal::float3 _e724_1 = v_17_;
                float _e731_ = global.twilight;
                key_1_ = metal::dot(_e719_1.xz, metal::normalize(metal::float2(-(_e721_1.z), _e724_1.x))) * (1.0 - (0.6 * _e731_));
                metal::float3 _e736_1 = c_8_;
                float _e739_1 = across_2_;
                float _e741_ = key_1_;
                float _e743_ = sunlight;
                float _e747_ = key_1_;
                c_8_ = _e736_1 * ((1.0 + (((0.36 * _e739_1) * _e741_) * _e743_)) - (0.08 * metal::abs(_e747_)));
                metal::float3 _e752_ = c_8_;
                metal::float3 _e753_ = global.glow;
                float _e754_1 = sunlight;
                metal::float4 _e758_1 = global.weather;
                float _e763_ = sun_6_;
                metal::float4 _e769_ = leaf;
                c_8_ = _e752_ + ((((_e753_ * _e754_1) * (0.071 + (0.13 * _e758_1.z))) * metal::pow(_e763_, 5.0)) * metal::smoothstep(0.23, 0.85, _e769_.w));
                metal::float3 _e774_1 = c_8_;
                metal::float3 _e780_ = global.fill;
                metal::float4 _e784_1 = global.weather;
                float _e786_ = frost;
                c_8_ = metal::mix(_e774_1, metal::float3(0.79, 0.86, 0.92) * (metal::float3(0.3) + _e780_), metal::float3((_e784_1.z * _e786_) * 0.8));
                float _e792_1 = global.season;
                if (_e792_1 == 1.0) {
                    metal::float3 _e795_1 = c_8_;
                    metal::float3 _e796_1 = c_8_;
                    metal::float3 _e800_ = c_8_;
                    metal::float3 _e804_1 = c_8_;
                    metal::float3 _e811_2 = point_1_;
                    c_8_ = metal::mix(_e795_1, metal::float3(_e796_1.y * 1.99, _e800_.y * 0.84, _e804_1.z * 0.64), metal::float3(0.55 + (0.33 * metal::sin(_e811_2.x * 0.8))));
                }
                float _e820_ = global.season;
                if (_e820_ == 2.0) {
                    {
                        metal::float3 _e825_ = point_1_;
                        float _e827_1 = global.snowRise;
                        frostLine = metal::smoothstep(235.0, 485.0, _e825_.y - _e827_1);
                        metal::float3 _e831_1 = c_8_;
                        metal::float3 _e837_ = global.fill;
                        float _e841_1 = frostLine;
                        metal::float3 _e844_ = c_8_;
                        c_8_ = metal::mix(_e831_1, metal::float3(0.785, 0.857, 0.93) * (metal::float3(0.27) + _e837_), metal::float3((_e841_1 * metal::smoothstep(0.23, 0.6, _e844_.y)) * 0.92));
                    }
                }
                float _e852_2 = global.season;
                if (_e852_2 == 3.0) {
                    metal::float3 _e855_ = c_8_;
                    c_8_ = _e855_ * metal::float3(1.17, 1.13, 0.88);
                }
            }
        } else {
            int _e861_1 = kind_1_;
            if (_e861_1 == 67) {
                {
                    metal::float2 _e864_ = uv_1_;
                    wall_3_ = _e864_ * metal::float2(0.048, 0.087);
                    metal::float2 _e870_ = wall_3_;
                    float _e1083 = noise2_(_e870_ * 0.16, grain_t, grain_s);
                    macro = _e1083;
                    metal::float2 _e875_1 = wall_3_;
                    float _e877_ = macro;
                    float _e1090 = noise2_(_e875_1 + metal::float2(0.061 * _e877_), grain_t, grain_s);
                    grainy = _e1090;
                    float _e885_ = grainy;
                    fault = metal::smoothstep(0.012, 0.087, metal::abs(_e885_ - 0.485));
                    metal::float2 _e891_ = wall_3_;
                    float _e1101 = noise2_(_e891_ * 3.14, grain_t, grain_s);
                    grains = _e1101;
                    metal::float2 _e897_1 = uv_1_;
                    metal::float2 _e901_ = uv_1_;
                    float _e906_ = macro;
                    ledge = metal::sin(((1.5 * _e897_1.y) + (0.38 * _e901_.x)) + (12.0 * _e906_));
                    metal::float3 _e911_ = tint_1_;
                    float _e919_ = grainy;
                    float _e923_ = macro;
                    float _e927_1 = grains;
                    float _e931_ = ledge;
                    float _e937_ = fault;
                    c_8_ = ((_e911_ * metal::float3(0.65, 0.8, 1.03)) * ((((0.14 + (0.31 * _e919_)) + (0.18 * _e923_)) + (0.47 * _e927_1)) + (0.084 * _e931_))) * (0.62 + (0.38 * _e937_));
                    metal::float2 _e944_1 = uv_1_;
                    bounce_1_ = 1.0 - metal::smoothstep(0.4, 10.0, _e944_1.y);
                    metal::float3 _e949_ = c_8_;
                    float _e954_ = bounce_1_;
                    float _e958_ = grainy;
                    c_8_ = _e949_ + ((metal::float3(0.26, 0.065, 0.011) * _e954_) * (0.25 + (0.92 * _e958_)));
                }
            } else {
                int _e963_ = kind_1_;
                if (_e963_ == 68) {
                    {
                        metal::float2 _e966_1 = uv_1_;
                        flow = _e966_1 * metal::float2(0.036, 0.083);
                        metal::float2 _e972_ = flow;
                        float _e975_ = global.time;
                        float _e1193 = noise2_((_e972_ * 0.33) + metal::float2(-(_e975_) * 0.008, 0.0), grain_t, grain_s);
                        n_5_ = _e1193;
                        metal::float2 _e984_1 = flow;
                        float _e986_ = n_5_;
                        float _e988_ = global.time;
                        float _e992_ = n_5_;
                        float _e1209 = noise2_(_e984_1 + metal::float2((0.18 * _e986_) - (_e988_ * 0.025), _e992_ * 0.12), grain_t, grain_s);
                        magma = _e1209;
                        float _e1002_ = magma;
                        veins = 1.0 - metal::smoothstep(0.012, 0.125, metal::abs(_e1002_ - 0.48));
                        metal::float2 _e1010_ = flow;
                        float _e1012_ = global.time;
                        float _e1016_ = magma;
                        float _e1233 = noise2_((2.8 * _e1010_) + metal::float2(-(_e1012_) * 0.082, _e1016_ * 0.27), grain_t, grain_s);
                        breakup = _e1233;
                        float _e1025_ = n_5_;
                        float _e1028_ = magma;
                        float _e1033_ = breakup;
                        heat = metal::smoothstep(0.27, 0.68, ((_e1025_ * 0.41) + (_e1028_ * 0.42)) + (0.17 * _e1033_));
                        metal::float3 _e1042_ = tint_1_;
                        float _e1045_ = heat;
                        float _e1052_ = veins;
                        c_8_ = metal::mix(metal::float3(0.105, 0.035, 0.032), _e1042_ * 1.27, metal::float3(_e1045_)) + (metal::float3(0.9, 0.55, 0.11) * _e1052_);
                    }
                } else {
                    int _e1055_ = kind_1_;
                    if (_e1055_ == 66) {
                        {
                            metal::float2 _e1058_ = uv_1_;
                            metal::float4 _e1061_ = forest_t.sample(forest_s, _e1058_, metal::bias(-0.65));
                            ink_1_ = _e1061_.w;
                            metal::float3 _e1064_1 = tint_1_;
                            selected = _e1064_1.x > 0.5;
                            bool _e1069_ = selected;
                            if (_e1069_) {
                                local_33_ = metal::float3(0.37, 0.99, 0.82);
                            } else {
                                local_33_ = metal::float3(0.017, 0.15, 0.214);
                            }
                            metal::float3 _e1079_ = local_33_;
                            panel = _e1079_;
                            bool _e1081_ = selected;
                            if (_e1081_) {
                                local_34_ = metal::float3(0.006, 0.074, 0.096);
                            } else {
                                local_34_ = metal::float3(0.93, 0.97, 0.98);
                            }
                            metal::float3 _e1091_1 = local_34_;
                            text = _e1091_1;
                            metal::float3 _e1093_ = panel;
                            metal::float3 _e1094_1 = text;
                            float _e1095_ = ink_1_;
                            metal::float3 _e1100_ = global.fill;
                            metal::float3 _e1105_1 = global.beam;
                            float _e1107_ = sunlight;
                            c_8_ = metal::mix(_e1093_, _e1094_1, metal::float3(_e1095_)) * ((metal::float3(0.88) + (0.17 * _e1100_)) + ((0.16 * _e1105_1) * _e1107_));
                        }
                    } else {
                        int _e1111_1 = kind_1_;
                        if (_e1111_1 == 27) {
                            {
                                metal::float3 _e1115_ = point_1_;
                                metal::float3 _e1117_1 = point_1_;
                                metal::float3 _e1122_ = point_1_;
                                float _e1125_ = global.time;
                                metal::float4 _e1130_ = grain_t.sample(grain_s, metal::float2(0.15 * (_e1115_.x + _e1117_1.z), (0.026 * _e1122_.y) + (_e1125_ * 0.17)));
                                foam = _e1130_.x;
                                float _e1143_ = foam;
                                metal::float3 _e1147_ = global.fill;
                                metal::float3 _e1149_1 = global.beam;
                                c_8_ = metal::mix(metal::float3(0.17, 0.46, 0.6), metal::float3(0.96, 0.99, 1.0), metal::float3(metal::smoothstep(0.28, 0.72, _e1143_))) * (_e1147_ + (0.37 * _e1149_1));
                            }
                        } else {
                            {
                                metal::float3 _e1153_ = N_1_;
                                n_6_ = metal::normalize(_e1153_);
                                metal::float3 _e1156_1 = n_6_;
                                metal::float3 _e1157_ = global.light;
                                dotL = metal::dot(_e1156_1, _e1157_);
                                float _e1161_ = dotL;
                                facing_9_ = metal::max(0.0, _e1161_);
                                float _e1164_ = sunlight;
                                float _e1165_1 = d_10_;
                                int _e1166_ = kind_1_;
                                int _e1169_ = kind_1_;
                                if (!((_e1166_ == 0))) {
                                    local_40 = _e1169_ == 11;
                                } else {
                                    local_40 = true;
                                }
                                bool _e1402 = local_40;
                                if (_e1402) {
                                    local_35_ = 0.16;
                                } else {
                                    float _e1174_ = facing_9_;
                                    local_35_ = _e1174_;
                                }
                                float _e1176_ = local_35_;
                                float _e1406 = visibility(_e1165_1, _e1176_, global, occlusion_t, occlusion_s, point_1_);
                                lit_7_ = _e1164_ * _e1406;
                                metal::float3 _e1182_1 = v_17_;
                                metal::float3 _e1183_ = n_6_;
                                fresnel_2_ = metal::pow(1.0 - metal::min(1.0, metal::abs(metal::dot(_e1182_1, _e1183_))), 3.0);
                                metal::float3 _e1191_ = v_17_;
                                metal::float3 _e1192_ = n_6_;
                                metal::float3 _e1194_ = global.light;
                                spec = metal::max(metal::dot(metal::reflect(_e1191_, _e1192_), _e1194_), 0.0);
                                int _e1205_ = kind_1_;
                                int _e1208_ = kind_1_;
                                if (!((_e1205_ == 3))) {
                                    local_41 = _e1208_ == 4;
                                } else {
                                    local_41 = true;
                                }
                                bool _e1439 = local_41;
                                if (_e1439) {
                                    {
                                        int _e1212_1 = kind_1_;
                                        float _e1215_ = d_10_;
                                        if (_e1212_1 == 4) {
                                            local_42 = _e1215_ < 299.0;
                                        } else {
                                            local_42 = false;
                                        }
                                        bool _e1450 = local_42;
                                        if (_e1450) {
                                            metal::discard_fragment();
                                        }
                                        float _e1220_ = d_10_;
                                        metal::float3 _e1452 = land(n_6_, _e1220_, material_3_, global, grain_t, grain_s, point_1_, tint_1_, uv_1_, kind_1_);
                                        c_8_ = _e1452;
                                        metal::float3 _e1226_ = n_6_;
                                        metal::float3 _e1227_ = global.light;
                                        facing_9_ = metal::max(0.0, metal::dot(_e1226_, _e1227_));
                                        float _e1230_1 = global.season;
                                        if (_e1230_1 == 1.0) {
                                            metal::float3 _e1233_ = c_8_;
                                            c_8_ = _e1233_ * metal::float3(1.18, 0.915, 0.77);
                                        }
                                        float _e1239_ = global.season;
                                        if (_e1239_ == 2.0) {
                                            {
                                                metal::float3 _e1242_1 = point_1_;
                                                metal::float3 _e1246_ = point_1_;
                                                float _e1488 = noise2_((_e1242_1.xz * 0.014) + metal::float2(_e1246_.y * 0.024), grain_t, grain_s);
                                                drift_3_ = _e1488;
                                                metal::float3 _e1254_ = point_1_;
                                                float _e1256_ = global.snowRise;
                                                float _e1259_ = drift_3_;
                                                level = (_e1254_.y - _e1256_) + (124.0 * (_e1259_ - 0.5));
                                                metal::float3 _e1267_1 = n_6_;
                                                float _e1270_ = drift_3_;
                                                float _e1278_ = level;
                                                cover = metal::smoothstep(0.68, 0.99, _e1267_1.y + (0.21 * (_e1270_ - 0.5))) * metal::smoothstep(235.0, 485.0, _e1278_);
                                                metal::float3 _e1282_1 = c_8_;
                                                float _e1289_ = drift_3_;
                                                float _e1293_ = cover;
                                                c_8_ = metal::mix(_e1282_1, metal::float3(0.748, 0.829, 0.91) * (0.78 + (0.39 * _e1289_)), metal::float3(_e1293_ * 0.94));
                                                metal::float2 _e1298_1 = material_3_;
                                                float _e1302_ = cover;
                                                material_3_ = metal::mix(_e1298_1, metal::float2(0.79, 0.018), metal::float2(_e1302_));
                                            }
                                        }
                                        float _e1305_ = global.season;
                                        if (_e1305_ == 3.0) {
                                            metal::float3 _e1308_ = c_8_;
                                            c_8_ = _e1308_ * metal::float3(0.98, 1.075, 1.05);
                                        }
                                    }
                                } else {
                                    int _e1314_ = kind_1_;
                                    int _e1317_ = kind_1_;
                                    int _e1321_ = kind_1_;
                                    if (!((_e1314_ == 5))) {
                                        local_43 = _e1317_ == 32;
                                    } else {
                                        local_43 = true;
                                    }
                                    bool _e1566 = local_43;
                                    if (!(_e1566)) {
                                        local_44 = _e1321_ == 39;
                                    } else {
                                        local_44 = true;
                                    }
                                    bool _e1573 = local_44;
                                    if (_e1573) {
                                        {
                                            metal::float3 _e1325_ = v_17_;
                                            metal::float3 _e1326_ = n_6_;
                                            metal::float3 _e1576 = asphalt(_e1325_, _e1326_, worn_3_, global, grain_t, grain_s, point_1_, tint_1_, uv_1_, kind_1_);
                                            c_8_ = _e1576;
                                        }
                                    } else {
                                        int _e1330_ = kind_1_;
                                        if (_e1330_ == 29) {
                                            {
                                                metal::float2 _e1333_1 = uv_1_;
                                                block = _e1333_1 * metal::float2(4.7, 6.8);
                                                metal::float2 _e1341_1 = block;
                                                metal::float2 _e1342_ = metal::fwidth(_e1341_1);
                                                blur_2_ = metal::smoothstep(0.3, 1.0, metal::length(_e1342_));
                                                metal::float2 _e1347_1 = block;
                                                metal::float2 _e1350_ = block;
                                                float _e1352_ = metal::floor(_e1350_.y);
                                                block.x = _e1347_1.x + (0.5 * (_e1352_ - (metal::floor(_e1352_ / 2.0) * 2.0)));
                                                metal::float2 _e1360_ = block;
                                                edge_4_ = metal::abs((metal::fract(_e1360_) * 2.0) - metal::float2(1.0));
                                                metal::float2 _e1371_ = edge_4_;
                                                metal::float2 _e1372_ = edge_4_;
                                                metal::float2 _e1374_ = edge_4_;
                                                joint = metal::smoothstep(0.74, 1.02, metal::length((_e1371_ * _e1372_) * _e1374_));
                                                metal::float2 _e1379_ = block;
                                                float _e1629 = noise2_(metal::floor(_e1379_) * 0.019, grain_t, grain_s);
                                                stone_2_ = _e1629;
                                                float _e1393_1 = stone_2_;
                                                paving = metal::mix(metal::float3(0.236, 0.223, 0.21), metal::float3(0.525, 0.515, 0.472), metal::float3(_e1393_1));
                                                metal::float3 _e1397_ = paving;
                                                float _e1400_ = joint;
                                                float _e1408_ = blur_2_;
                                                c_8_ = metal::mix(_e1397_ * (1.0 - (0.4 * _e1400_)), metal::float3(0.338, 0.331, 0.314), metal::float3(_e1408_));
                                                metal::float3 _e1411_ = c_8_;
                                                metal::float3 _e1414_ = point_1_;
                                                float _e1661 = noise2_(_e1414_.xz * 0.28, grain_t, grain_s);
                                                c_8_ = _e1411_ * (0.78 + (0.38 * _e1661));
                                                metal::float2 _e1422_ = uv_1_;
                                                border = metal::abs(metal::abs(_e1422_.x) - 3.72);
                                                metal::float3 _e1429_1 = c_8_;
                                                metal::float3 _e1430_1 = c_8_;
                                                float _e1433_ = border;
                                                metal::float2 _e1436_ = uv_1_;
                                                float _e1438_ = metal::fwidth(_e1436_.x);
                                                float _e1684 = band_2_(_e1433_, 0.19, metal::max(0.018, _e1438_));
                                                c_8_ = metal::mix(_e1429_1, _e1430_1 * 1.44, metal::float3(_e1684));
                                            }
                                        } else {
                                            int _e1443_ = kind_1_;
                                            if (_e1443_ == 20) {
                                                {
                                                    metal::float3 _e1446_1 = point_1_;
                                                    metal::float4 _e1450_ = grain_t.sample(grain_s, _e1446_1.xz * 0.17);
                                                    grit_3_ = _e1450_;
                                                    metal::float4 _e1461_ = grit_3_;
                                                    metal::float4 _e1465_ = grit_3_;
                                                    c_8_ = metal::mix(metal::float3(0.288, 0.212, 0.159), metal::float3(0.84, 0.73, 0.51), metal::float3((0.6 * _e1461_.x) + (0.4 * _e1465_.y)));
                                                    metal::float2 _e1471_ = uv_1_;
                                                    metal::float4 _e1477_ = grit_3_;
                                                    track = metal::abs((metal::abs(_e1471_.x) - 1.73) + (0.09 * (_e1477_.x - 0.5)));
                                                    metal::float3 _e1485_ = c_8_;
                                                    float _e1490_ = track;
                                                    c_8_ = _e1485_ * (0.78 + (0.22 * metal::smoothstep(0.08, 0.45, metal::abs(_e1490_ - 0.64))));
                                                    metal::float3 _e1498_ = c_8_;
                                                    metal::float2 _e1503_ = uv_1_;
                                                    metal::float4 _e1508_ = grit_3_;
                                                    c_8_ = _e1498_ * (1.0 + ((0.26 * metal::smoothstep(3.04, 4.37, metal::abs(_e1503_.x))) * (_e1508_.x - 0.26)));
                                                }
                                            } else {
                                                int _e1515_ = kind_1_;
                                                if (_e1515_ == 16) {
                                                    {
                                                        metal::float2 _e1518_ = uv_1_;
                                                        y_2_ = _e1518_.y * 4.4;
                                                        metal::float2 _e1523_ = uv_1_;
                                                        float _e1527_ = y_2_;
                                                        wood = metal::float2(_e1523_.x * 0.022, _e1527_ * 0.18);
                                                        float _e1534_ = y_2_;
                                                        float _e1535_ = metal::fwidth(_e1534_);
                                                        grainWidth = metal::max(0.01, 0.5 * _e1535_);
                                                        float _e1540_ = grainWidth;
                                                        float _e1543_ = grainWidth;
                                                        float _e1545_ = y_2_;
                                                        float _e1554_ = grainWidth;
                                                        joint_1_ = metal::mix(metal::smoothstep(0.039 - _e1540_, 0.056 + _e1543_, metal::abs(metal::fract(_e1545_) - 0.5)), 0.92, metal::smoothstep(0.08, 0.42, _e1554_));
                                                        metal::float2 _e1566_ = wood;
                                                        float _e1808 = noise2_(_e1566_, grain_t, grain_s);
                                                        c_8_ = metal::mix(metal::float3(0.349, 0.273, 0.231), metal::float3(0.71, 0.59, 0.436), metal::float3(_e1808));
                                                        metal::float3 _e1570_ = c_8_;
                                                        float _e1573_ = joint_1_;
                                                        metal::float2 _e1577_ = wood;
                                                        metal::float4 _e1578_ = grain_t.sample(grain_s, _e1577_);
                                                        c_8_ = _e1570_ * ((0.58 + (0.36 * _e1573_)) + (0.16 * _e1578_.y));
                                                        metal::float3 _e1583_ = c_8_;
                                                        metal::float2 _e1588_ = uv_1_;
                                                        c_8_ = _e1583_ * (1.0 - (0.35 * metal::smoothstep(3.45, 4.48, metal::abs(_e1588_.x))));
                                                        metal::float2 _e1595_ = uv_1_;
                                                        metal::float2 _e1602_ = uv_1_;
                                                        float _e1604_ = metal::fwidth(_e1602_.x);
                                                        float _e1860 = band_2_(metal::abs(_e1595_.x) - 3.66, 0.103, metal::max(0.01, _e1604_));
                                                        strip_1_ = _e1860;
                                                        metal::float3 _e1608_ = c_8_;
                                                        float _e1613_ = strip_1_;
                                                        float _e1614_ = joint_1_;
                                                        c_8_ = metal::mix(_e1608_, metal::float3(0.852, 0.737, 0.451), metal::float3((_e1613_ * _e1614_) * 0.81));
                                                    }
                                                } else {
                                                    int _e1620_ = kind_1_;
                                                    if (_e1620_ == 10) {
                                                        {
                                                            metal::float3 _e1623_ = point_1_;
                                                            metal::float3 _e1625_ = n_6_;
                                                            metal::float3 _e1627_ = n_6_;
                                                            metal::float3 _e1634_ = point_1_;
                                                            tiles = metal::float2(metal::dot(_e1623_.xz, metal::float2(_e1625_.z, -(_e1627_.x))) * 4.3, _e1634_.y * 6.0);
                                                            metal::float2 _e1642_ = tiles;
                                                            float _e1644_ = metal::fwidth(_e1642_.y);
                                                            lines = metal::smoothstep(0.27, 1.7, _e1644_);
                                                            metal::float2 _e1647_ = tiles;
                                                            tile = metal::fract(_e1647_);
                                                            metal::float3 _e1650_ = c_8_;
                                                            metal::float2 _e1655_ = tile;
                                                            metal::float2 _e1663_ = tile;
                                                            float _e1669_ = lines;
                                                            c_8_ = _e1650_ * metal::mix((0.59 + (0.21 * metal::smoothstep(0.0, 0.21, _e1655_.x))) + (0.21 * metal::smoothstep(0.03, 0.31, _e1663_.y)), 0.94, _e1669_);
                                                        }
                                                    } else {
                                                        int _e1672_ = kind_1_;
                                                        if (_e1672_ == 11) {
                                                            {
                                                                metal::float3 _e1675_ = c_8_;
                                                                metal::float3 _e1678_ = point_1_;
                                                                metal::float3 _e1685_ = point_1_;
                                                                float _e1943 = noise2_((_e1678_.xz * 0.041) + (metal::float2(0.26, 0.08) * _e1685_.y), grain_t, grain_s);
                                                                c_8_ = _e1675_ * (0.92 + (0.12 * _e1943));
                                                            }
                                                        } else {
                                                            int _e1693_ = kind_1_;
                                                            if (_e1693_ == 63) {
                                                                {
                                                                    metal::float2 _e1696_ = uv_1_;
                                                                    block_1_ = _e1696_ * metal::float2(1.23, 2.78);
                                                                    metal::float2 _e1704_ = block_1_;
                                                                    metal::float2 _e1705_ = metal::fwidth(_e1704_);
                                                                    blur_3_ = metal::smoothstep(0.16, 0.94, metal::length(_e1705_));
                                                                    metal::float2 _e1710_ = block_1_;
                                                                    metal::float2 _e1713_ = block_1_;
                                                                    float _e1715_ = metal::floor(_e1713_.y);
                                                                    block_1_.x = _e1710_.x + (0.5 * (_e1715_ - (metal::floor(_e1715_ / 2.0) * 2.0)));
                                                                    metal::float2 _e1723_ = block_1_;
                                                                    float _e1984 = noise2_(metal::floor(_e1723_) * 0.074, grain_t, grain_s);
                                                                    chip = _e1984;
                                                                    metal::float2 _e1729_ = block_1_;
                                                                    joint_2_ = metal::abs(metal::fract(_e1729_) - metal::float2(0.5));
                                                                    metal::float2 _e1738_ = joint_2_;
                                                                    metal::float2 _e1740_ = joint_2_;
                                                                    seam_1_ = metal::smoothstep(0.437, 0.49, metal::max(_e1738_.x, _e1740_.y));
                                                                    metal::float3 _e1745_ = c_8_;
                                                                    float _e1748_ = chip;
                                                                    float _e1752_ = seam_1_;
                                                                    float _e1756_ = blur_3_;
                                                                    metal::float3 _e1760_ = point_1_;
                                                                    float _e2008 = noise2_(_e1760_.xz * 0.17, grain_t, grain_s);
                                                                    c_8_ = _e1745_ * (metal::mix((0.72 + (0.54 * _e1748_)) - (0.29 * _e1752_), 0.94, _e1756_) * (0.76 + (0.46 * _e2008)));
                                                                    metal::float3 _e1769_ = c_8_;
                                                                    metal::float3 _e1773_ = global.roadFilm;
                                                                    metal::float2 _e1780_ = uv_1_;
                                                                    c_8_ = _e1769_ * (1.0 - ((0.22 + (0.32 * _e1773_.x)) * (1.0 - metal::smoothstep(0.06, 0.52, _e1780_.y))));
                                                                }
                                                            } else {
                                                                int _e1787_ = kind_1_;
                                                                if (_e1787_ == 19) {
                                                                    {
                                                                        metal::float3 _e1790_ = point_1_;
                                                                        metal::float3 _e1794_ = point_1_;
                                                                        metal::float3 _e1799_ = point_1_;
                                                                        metal::float3 _e1801_ = point_1_;
                                                                        metal::float3 _e1806_ = point_1_;
                                                                        rock = metal::float2((_e1790_.x * 0.94) + (_e1794_.z * 0.34), (_e1799_.y + (_e1801_.x * 0.21)) - (_e1806_.z * 0.47));
                                                                        metal::float2 _e1813_ = rock;
                                                                        metal::float4 _e1816_ = grain_t.sample(grain_s, _e1813_ * 0.016);
                                                                        grainRock = _e1816_;
                                                                        metal::float2 _e1818_ = rock;
                                                                        metal::float4 _e1821_ = grainRock;
                                                                        metal::float4 _e1827_ = grain_t.sample(grain_s, (_e1818_ * 0.19) + metal::float2(_e1821_.x * 0.063));
                                                                        grit_4_ = _e1827_;
                                                                        metal::float2 _e1829_ = rock;
                                                                        metal::float4 _e1833_ = grainRock;
                                                                        metal::float4 _e1839_ = grit_4_;
                                                                        cleft = metal::abs(metal::fract(((_e1829_.y * 0.81) + (_e1833_.x * 1.71)) + (0.23 * _e1839_.x)) - 0.5);
                                                                        metal::float3 _e1848_ = c_8_;
                                                                        bare = _e1848_;
                                                                        metal::float3 _e1850_ = c_8_;
                                                                        metal::float4 _e1853_ = grainRock;
                                                                        metal::float4 _e1858_ = grit_4_;
                                                                        float _e1866_ = cleft;
                                                                        c_8_ = _e1850_ * (((0.41 + (0.86 * _e1853_.y)) + (0.57 * _e1858_.x)) - (0.23 * (1.0 - metal::smoothstep(0.01, 0.11, _e1866_))));
                                                                        metal::float3 _e1874_ = c_8_;
                                                                        metal::float3 _e1876_ = c_8_;
                                                                        sandstone = metal::smoothstep(0.12, 0.26, _e1874_.x - _e1876_.z);
                                                                        float _e1881_ = sandstone;
                                                                        if (_e1881_ > 0.0) {
                                                                            {
                                                                                metal::float3 _e1884_ = point_1_;
                                                                                metal::float4 _e1887_ = grainRock;
                                                                                h_6_ = _e1884_.y + (0.9 * (_e1887_.x - 0.5));
                                                                                float _e1894_ = h_6_;
                                                                                metal::float3 _e1899_ = point_1_;
                                                                                float _e2167 = noise2_(metal::float2(_e1894_ * 0.36, 3.7 + (0.004 * _e1899_.x)), grain_t, grain_s);
                                                                                bed_1_ = _e2167;
                                                                                float _e1906_ = h_6_;
                                                                                metal::float3 _e1911_ = point_1_;
                                                                                float _e2179 = noise2_(metal::float2(_e1906_ * 2.3, 7.1 + (0.01 * _e1911_.z)), grain_t, grain_s);
                                                                                thin = _e2179;
                                                                                float _e1928_ = bed_1_;
                                                                                tone = metal::mix(metal::float3(1.14, 0.98, 0.86), metal::float3(0.8, 0.56, 0.46), metal::float3(metal::smoothstep(0.3, 0.7, _e1928_)));
                                                                                metal::float3 _e1933_ = tone;
                                                                                float _e1936_ = thin;
                                                                                float _e1940_ = h_6_;
                                                                                float _e1943_ = metal::fwidth(_e1940_ * 2.3);
                                                                                tone = _e1933_ * (0.92 + (0.16 * metal::mix(_e1936_, 0.5, metal::smoothstep(0.15, 0.6, _e1943_))));
                                                                                metal::float3 _e1949_ = tone;
                                                                                metal::float4 _e1952_ = grit_4_;
                                                                                metal::float4 _e1957_ = grainRock;
                                                                                tone = _e1949_ * (0.66 + ((0.62 * _e1952_.x) * (0.6 + (0.8 * _e1957_.y))));
                                                                                metal::float3 _e1967_ = n_6_;
                                                                                wall_4_ = 1.0 - metal::smoothstep(0.35, 0.8, _e1967_.y);
                                                                                metal::float3 _e1974_ = point_1_;
                                                                                float _e1982_ = h_6_;
                                                                                metal::float4 _e1986_ = grain_t.sample(grain_s, metal::float2(metal::dot(_e1974_.xz, metal::float2(0.71, 0.71)) * 0.021, _e1982_ * 0.0011));
                                                                                varnish = metal::smoothstep(0.5, 0.78, _e1986_.x);
                                                                                metal::float3 _e1990_ = tone;
                                                                                float _e1993_ = varnish;
                                                                                float _e1995_ = wall_4_;
                                                                                tone = _e1990_ * (1.0 - ((0.42 * _e1993_) * _e1995_));
                                                                                metal::float3 _e1999_ = tone;
                                                                                metal::float3 _e2006_ = n_6_;
                                                                                tone = metal::mix(_e1999_, metal::float3(1.16, 1.06, 0.92), metal::float3(metal::smoothstep(0.75, 0.95, _e2006_.y) * 0.6));
                                                                                metal::float3 _e2013_ = c_8_;
                                                                                metal::float3 _e2014_ = bare;
                                                                                metal::float3 _e2015_ = tone;
                                                                                float _e2017_ = sandstone;
                                                                                c_8_ = metal::mix(_e2013_, _e2014_ * _e2015_, metal::float3(_e2017_));
                                                                            }
                                                                        }
                                                                        metal::float3 _e2020_ = n_6_;
                                                                        metal::float4 _e2023_ = grainRock;
                                                                        metal::float4 _e2030_ = grit_4_;
                                                                        adhesion = (_e2020_.y + (0.76 * (_e2023_.x - 0.5))) + (0.4 * (_e2030_.y - 0.5));
                                                                        float _e2039_ = adhesion;
                                                                        metal::float3 _e2043_ = point_1_;
                                                                        float _e2045_ = global.snowRise;
                                                                        metal::float4 _e2048_ = grainRock;
                                                                        cap = metal::smoothstep(0.46, 0.92, _e2039_) * metal::smoothstep(1310.0, 1910.0, (_e2043_.y - _e2045_) + (230.0 * (_e2048_.y - 0.5)));
                                                                        metal::float3 _e2057_ = c_8_;
                                                                        metal::float4 _e2064_ = grit_4_;
                                                                        float _e2069_ = cap;
                                                                        c_8_ = metal::mix(_e2057_, metal::float3(0.717, 0.797, 0.895) * (0.77 + (0.48 * _e2064_.x)), metal::float3(_e2069_));
                                                                        metal::float3 _e2072_ = global.roadFilm;
                                                                        float _e2075_ = cap;
                                                                        metal::float4 _e2080_ = grainRock;
                                                                        damp_1_ = (_e2072_.x * (1.0 - _e2075_)) * (0.76 - (0.38 * _e2080_.x));
                                                                        float _e2086_ = cap;
                                                                        float _e2087_ = damp_1_;
                                                                        metal::float4 _e2088_ = grit_4_;
                                                                        metal::float2 _e2354 = mineral(_e2086_, _e2087_, _e2088_.x);
                                                                        material_3_ = _e2354;
                                                                        metal::float3 _e2091_ = c_8_;
                                                                        float _e2094_ = damp_1_;
                                                                        c_8_ = _e2091_ * (1.0 - (0.34 * _e2094_));
                                                                    }
                                                                } else {
                                                                    int _e2098_ = kind_1_;
                                                                    if (_e2098_ == 33) {
                                                                        {
                                                                            metal::float2 _e2109_ = uv_1_;
                                                                            float _e2368 = numberInk(_e2109_, draw, actors, actorVarying_1_, _buffer_sizes);
                                                                            c_8_ = metal::mix(metal::float3(0.989, 0.983, 0.923), metal::float3(0.045, 0.069, 0.103), metal::float3(_e2368));
                                                                            metal::float2 _e2113_ = uv_1_;
                                                                            if (_e2113_.y > 0.9) {
                                                                                c_8_ = metal::float3(0.98, 0.32, 0.09);
                                                                            }
                                                                        }
                                                                    } else {
                                                                        int _e2121_ = kind_1_;
                                                                        if (_e2121_ == 36) {
                                                                            {
                                                                                metal::float2 _e2128_ = uv_1_;
                                                                                link = 0.34 + (0.83 * metal::smoothstep(0.07, 0.21, metal::abs(metal::fract(_e2128_.x) - 0.5)));
                                                                                metal::float3 _e2138_ = c_8_;
                                                                                float _e2139_ = link;
                                                                                metal::float2 _e2143_ = uv_1_;
                                                                                float _e2145_ = metal::fwidth(_e2143_.x);
                                                                                c_8_ = _e2138_ * metal::mix(_e2139_, 0.93, metal::smoothstep(0.19, 0.5, _e2145_));
                                                                            }
                                                                        } else {
                                                                            int _e2149_ = kind_1_;
                                                                            if (_e2149_ == 17) {
                                                                                {
                                                                                    uint _e2423 = actorSlot(draw, actorVarying_1_);
                                                                                    float _e2152_ = actors[_e2423].kitIndex;
                                                                                    style_1_ = _e2152_;
                                                                                    metal::float2 _e2154_ = uv_1_;
                                                                                    metal::float2 _e2157_ = uv_1_;
                                                                                    diagonal = _e2154_.y + (0.55 * _e2157_.x);
                                                                                    metal::float2 _e2162_ = uv_1_;
                                                                                    metal::float2 _e2165_ = uv_1_;
                                                                                    chevron = _e2162_.y + (0.68 * metal::abs(_e2165_.x));
                                                                                    uint _e2447 = actorSlot(draw, actorVarying_1_);
                                                                                    metal::float4 _e2175_ = actors[_e2447].trim;
                                                                                    uint _e2452 = actorSlot(draw, actorVarying_1_);
                                                                                    metal::float4 _e2177_ = actors[_e2452].trim;
                                                                                    ink_2_ = metal::mix(metal::float3(0.049, 0.068, 0.133), _e2175_.xyz, metal::float3(_e2177_.w));
                                                                                    float _e2182_ = style_1_;
                                                                                    if (_e2182_ == 1.0) {
                                                                                        metal::float3 _e2185_ = c_8_;
                                                                                        metal::float3 _e2186_ = ink_2_;
                                                                                        metal::float2 _e2190_ = uv_1_;
                                                                                        c_8_ = metal::mix(_e2185_, _e2186_, metal::float3((1.0 - metal::smoothstep(0.04, 0.047, metal::abs(_e2190_.y - 0.065))) * 0.9));
                                                                                    }
                                                                                    float _e2201_ = style_1_;
                                                                                    if (_e2201_ == 2.0) {
                                                                                        metal::float3 _e2204_ = c_8_;
                                                                                        metal::float3 _e2205_ = ink_2_;
                                                                                        metal::float2 _e2209_ = uv_1_;
                                                                                        c_8_ = metal::mix(_e2204_, _e2205_, metal::float3(metal::smoothstep(-0.003, 0.003, _e2209_.x)));
                                                                                    }
                                                                                    float _e2214_ = style_1_;
                                                                                    if (_e2214_ == 3.0) {
                                                                                        metal::float3 _e2217_ = c_8_;
                                                                                        metal::float3 _e2218_ = ink_2_;
                                                                                        float _e2222_ = diagonal;
                                                                                        c_8_ = metal::mix(_e2217_, _e2218_, metal::float3(0.76 * metal::smoothstep(0.01, 0.02, metal::sin(_e2222_ * 51.0))));
                                                                                    }
                                                                                    float _e2230_ = style_1_;
                                                                                    if (_e2230_ == 4.0) {
                                                                                        {
                                                                                            metal::float3 _e2233_ = ink_2_;
                                                                                            metal::float3 _e2234_ = c_8_;
                                                                                            float _e2237_ = chevron;
                                                                                            c_8_ = metal::mix(_e2233_, _e2234_, metal::float3(metal::smoothstep(0.092, 0.098, _e2237_)));
                                                                                            metal::float3 _e2241_ = c_8_;
                                                                                            float _e2249_ = chevron;
                                                                                            c_8_ = metal::mix(_e2241_, metal::float3(1.0, 0.66, 0.17), metal::float3(1.0 - metal::smoothstep(0.009, 0.013, metal::abs(_e2249_ - 0.124))));
                                                                                        }
                                                                                    }
                                                                                    float _e2257_ = style_1_;
                                                                                    if (_e2257_ == 5.0) {
                                                                                        metal::float3 _e2260_ = c_8_;
                                                                                        metal::float3 _e2261_ = ink_2_;
                                                                                        metal::float2 _e2266_ = uv_1_;
                                                                                        c_8_ = metal::mix(_e2260_, _e2261_, metal::float3(0.92 * (1.0 - metal::smoothstep(0.19, 0.23, metal::abs(metal::fract((_e2266_.y * 7.0) + 0.35) - 0.5)))));
                                                                                    }
                                                                                    float _e2281_ = style_1_;
                                                                                    if (_e2281_ == 6.0) {
                                                                                        metal::float3 _e2284_ = c_8_;
                                                                                        metal::float3 _e2285_ = ink_2_;
                                                                                        metal::float2 _e2290_ = uv_1_;
                                                                                        c_8_ = metal::mix(_e2284_, _e2285_, metal::float3(0.94 * metal::smoothstep(0.32, -0.02, _e2290_.y)));
                                                                                    }
                                                                                    float _e2296_ = style_1_;
                                                                                    if (_e2296_ == 7.0) {
                                                                                        metal::float3 _e2299_ = c_8_;
                                                                                        metal::float3 _e2300_ = ink_2_;
                                                                                        metal::float2 _e2304_ = uv_1_;
                                                                                        c_8_ = metal::mix(_e2299_, _e2300_, metal::float3(0.92 * metal::smoothstep(0.088, 0.1, metal::abs(_e2304_.x))));
                                                                                    }
                                                                                    float _e2311_ = style_1_;
                                                                                    if (_e2311_ == 0.0) {
                                                                                        metal::float3 _e2314_ = c_8_;
                                                                                        metal::float2 _e2320_ = uv_1_;
                                                                                        c_8_ = _e2314_ * (0.79 + (0.27 * metal::smoothstep(-0.14, 0.12, _e2320_.y)));
                                                                                    }
                                                                                }
                                                                            } else {
                                                                                int _e2326_ = kind_1_;
                                                                                if (_e2326_ == 9) {
                                                                                    {
                                                                                        metal::float2 _e2329_ = uv_1_;
                                                                                        metal::float2 _e2331_ = uv_1_;
                                                                                        tip = _e2329_.y * _e2331_.y;
                                                                                        metal::float3 _e2335_ = c_8_;
                                                                                        metal::float3 _e2338_ = c_8_;
                                                                                        float _e2344_ = tip;
                                                                                        metal::float2 _e2349_ = uv_1_;
                                                                                        c_8_ = metal::mix(_e2335_ * 0.42, _e2338_ * metal::float3(1.12, 1.08, 0.9), metal::float3(_e2344_)) * (0.9 + (0.2 * _e2349_.y));
                                                                                        metal::float3 _e2354_ = c_8_;
                                                                                        float _e2357_ = tip;
                                                                                        metal::float3 _e2359_ = point_1_;
                                                                                        metal::float3 _e2360_ = global.eye;
                                                                                        metal::float3 _e2363_ = global.light;
                                                                                        c_8_ = _e2354_ * (1.0 + ((0.6 * _e2357_) * metal::pow(metal::max(metal::dot(metal::normalize(_e2359_ - _e2360_), _e2363_), 0.0), 3.0)));
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                                metal::float3 _e2372_ = global.fill;
                                metal::float3 _e2375_ = n_6_;
                                metal::float3 _e2385_ = n_6_;
                                indirect = (_e2372_ * (0.77 + (0.23 * _e2375_.y))) + (metal::float3(0.081, 0.049, 0.018) * (1.0 - _e2385_.y));
                                float _e2391_ = facing_9_;
                                diffuse = _e2391_;
                                int _e2393_ = kind_1_;
                                if (_e2393_ == 15) {
                                    float _e2397_ = dotL;
                                    diffuse = metal::max(0.0, (_e2397_ + 0.24) / 1.24);
                                } else {
                                    int _e2403_ = kind_1_;
                                    int _e2406_ = kind_1_;
                                    if (!((_e2403_ == 14))) {
                                        local_45 = _e2406_ == 17;
                                    } else {
                                        local_45 = true;
                                    }
                                    bool _e2709 = local_45;
                                    if (_e2709) {
                                        float _e2411_ = dotL;
                                        diffuse = metal::max(0.0, (_e2411_ + 0.12) / 1.12);
                                    }
                                }
                                float _e2417_ = lit_7_;
                                metal::float4 _e2419_ = global.weather;
                                lit_7_ = _e2417_ * (1.0 - (_e2419_.x * 0.69));
                                metal::float3 _e2425_ = c_8_;
                                metal::float3 _e2426_ = indirect;
                                float _e2427_ = lit_7_;
                                float _e2428_ = diffuse;
                                metal::float3 _e2430_ = global.beam;
                                c_8_ = _e2425_ * (_e2426_ + ((_e2427_ * _e2428_) * _e2430_));
                                float _e2434_ = global.detailLevel;
                                int _e2437_ = kind_1_;
                                int _e2440_ = kind_1_;
                                int _e2444_ = kind_1_;
                                if (_e2434_ > 1.5) {
                                    if (!((_e2437_ == 3))) {
                                        local_47 = _e2440_ == 4;
                                    } else {
                                        local_47 = true;
                                    }
                                    bool _e2759 = local_47;
                                    if (!(_e2759)) {
                                        local_48 = _e2444_ == 19;
                                    } else {
                                        local_48 = true;
                                    }
                                    bool _e2766 = local_48;
                                    local_46 = _e2766;
                                } else {
                                    local_46 = false;
                                }
                                bool _e2768 = local_46;
                                if (_e2768) {
                                    {
                                        metal::float4 _e2450_ = global.ranges;
                                        float _e2454_ = d_10_;
                                        gloss = 1.0 - (_e2450_.y * metal::smoothstep(18.0, 80.0, _e2454_));
                                        float _e2459_ = gloss;
                                        if (_e2459_ > 0.0) {
                                            metal::float3 _e2462_ = c_8_;
                                            metal::float3 _e2463_ = c_8_;
                                            metal::float3 _e2464_ = n_6_;
                                            metal::float3 _e2465_ = v_17_;
                                            float _e2466_ = facing_9_;
                                            float _e2467_ = lit_7_;
                                            metal::float2 _e2468_ = material_3_;
                                            metal::float3 _e2469_ = haze_11_;
                                            metal::float3 _e2791 = rockLight(_e2463_, _e2464_, _e2465_, _e2466_, _e2467_, _e2468_, _e2469_, global);
                                            float _e2471_ = gloss;
                                            c_8_ = metal::mix(_e2462_, _e2791, metal::float3(_e2471_));
                                        }
                                    }
                                }
                                int _e2474_ = kind_1_;
                                int _e2477_ = kind_1_;
                                int _e2481_ = kind_1_;
                                int _e2485_ = kind_1_;
                                int _e2489_ = kind_1_;
                                int _e2493_ = kind_1_;
                                if (!((_e2474_ == 5))) {
                                    local_49 = _e2477_ == 16;
                                } else {
                                    local_49 = true;
                                }
                                bool _e2815 = local_49;
                                if (!(_e2815)) {
                                    local_50 = _e2481_ == 20;
                                } else {
                                    local_50 = true;
                                }
                                bool _e2822 = local_50;
                                if (!(_e2822)) {
                                    local_51 = _e2485_ == 29;
                                } else {
                                    local_51 = true;
                                }
                                bool _e2829 = local_51;
                                if (!(_e2829)) {
                                    local_52 = _e2489_ == 32;
                                } else {
                                    local_52 = true;
                                }
                                bool _e2836 = local_52;
                                if (!(_e2836)) {
                                    local_53 = _e2493_ == 39;
                                } else {
                                    local_53 = true;
                                }
                                bool _e2843 = local_53;
                                roadway = _e2843;
                                bool _e2498_ = roadway;
                                metal::float3 _e2499_ = global.roadFilm;
                                metal::float3 _e2501_ = global.roadFilm;
                                if (_e2498_) {
                                    local_54 = metal::max(_e2499_.x, _e2501_.y) > 0.001;
                                } else {
                                    local_54 = false;
                                }
                                bool _e2859 = local_54;
                                if (_e2859) {
                                    {
                                        metal::float3 _e2507_ = n_6_;
                                        float _e2508_ = lit_7_;
                                        float _e2509_ = worn_3_;
                                        metal::float3 _e2863 = roadMoisture(_e2507_, _e2508_, _e2509_, global, grain_t, grain_s, point_1_, uv_1_, kind_1_);
                                        moisture = _e2863;
                                        metal::float3 _e2512_ = moisture;
                                        filmWater = _e2512_.x;
                                        metal::float3 _e2515_ = moisture;
                                        pool_1_ = _e2515_.y;
                                        metal::float3 _e2518_ = moisture;
                                        wet_3_ = _e2518_.z;
                                        metal::float3 _e2521_ = v_17_;
                                        metal::float3 _e2522_ = n_6_;
                                        r_4_ = metal::reflect(_e2521_, _e2522_);
                                        metal::float3 _e2525_ = haze_11_;
                                        metal::float3 _e2526_ = global.sky;
                                        metal::float3 _e2529_ = r_4_;
                                        reflection_2_ = metal::mix(_e2525_, _e2526_, metal::float3(metal::smoothstep(0.0, 0.44, _e2529_.y)));
                                        float _e2535_ = pool_1_;
                                        float _e2538_ = d_10_;
                                        metal::float4 _e2542_ = global.ranges;
                                        if (_e2535_ > 0.02) {
                                            local_55 = _e2538_ < 75.0;
                                        } else {
                                            local_55 = false;
                                        }
                                        bool _e2896 = local_55;
                                        if (_e2896) {
                                            local_56 = _e2542_.w < 1.0;
                                        } else {
                                            local_56 = false;
                                        }
                                        bool _e2903 = local_56;
                                        if (_e2903) {
                                            {
                                                metal::float3 _e2548_ = point_1_;
                                                float _e2553_ = global.time;
                                                metal::float4 _e2558_ = grain_t.sample(grain_s, (_e2548_.xz * 0.24) + metal::float2(0.0, _e2553_ * 0.085));
                                                metal::float4 _e2564_ = global.weather;
                                                metal::float4 _e2566_ = global.weather;
                                                metal::float3 _e2571_ = global.roadFilm;
                                                ripple = ((0.038 * (_e2558_.zw - metal::float2(0.5))) * (_e2564_.x - _e2566_.z)) * (1.0 - _e2571_.y);
                                                metal::float3 _e2576_ = v_17_;
                                                metal::float3 _e2577_ = n_6_;
                                                metal::float2 _e2578_ = ripple;
                                                metal::float2 _e2581_ = ripple;
                                                r_4_ = metal::reflect(_e2576_, metal::normalize(_e2577_ + metal::float3(_e2578_.x, 0.0, _e2581_.y)));
                                                metal::float3 _e2587_ = point_1_;
                                                metal::float3 _e2588_ = r_4_;
                                                metal::float2 _e2957 = cloudUV(_e2587_, _e2588_, global);
                                                q_11_ = _e2957;
                                                metal::float3 _e2591_ = r_4_;
                                                metal::float3 _e2593_ = haze_11_;
                                                metal::float3 _e2961 = environment(_e2591_, 0.073, _e2593_, global, grain_t, ridge_t, ridge_s);
                                                reflected_1_ = _e2961;
                                                metal::float2 _e2598_ = q_11_;
                                                float _e2963 = cloudCover(_e2598_, global, grain_t, grain_s);
                                                metal::float3 _e2603_ = r_4_;
                                                clouds_2_ = metal::smoothstep(0.45, 0.66, _e2963) * metal::smoothstep(0.09, 0.43, _e2603_.y);
                                                metal::float3 _e2608_ = reflection_2_;
                                                metal::float3 _e2609_ = reflected_1_;
                                                metal::float3 _e2610_ = haze_11_;
                                                float _e2611_ = clouds_2_;
                                                float _e2614_ = pool_1_;
                                                metal::float4 _e2616_ = global.ranges;
                                                reflection_2_ = metal::mix(_e2608_, metal::mix(_e2609_, _e2610_, metal::float3(_e2611_)), metal::float3(_e2614_ * (1.0 - _e2616_.w)));
                                            }
                                        }
                                        metal::float3 _e2622_ = c_8_;
                                        float _e2624_ = wet_3_;
                                        metal::float3 _e2629_ = reflection_2_;
                                        float _e2630_ = wet_3_;
                                        float _e2633_ = fresnel_2_;
                                        float _e2637_ = pool_1_;
                                        c_8_ = metal::mix(_e2622_ * (1.0 - (_e2624_ * 0.37)), _e2629_, metal::float3(_e2630_ * ((0.04 + (0.61 * _e2633_)) + (0.26 * _e2637_))));
                                        metal::float3 _e2643_ = global.roadFilm;
                                        if (_e2643_.y > 0.01) {
                                            {
                                                metal::float3 _e2655_ = point_1_;
                                                frostUV = metal::float2x2(metal::float2(0.8, 0.6), metal::float2(-0.6, 0.8)) * _e2655_.xz;
                                                metal::float2 _e2660_ = frostUV;
                                                float _e3032 = noise2_(_e2660_ * metal::float2(0.067, 0.034), grain_t, grain_s);
                                                metal::float3 _e2668_ = point_1_;
                                                float _e3038 = noise2_(_e2668_.xz * 0.173, grain_t, grain_s);
                                                frost_1_ = (0.68 * _e3032) + (0.32 * _e3038);
                                                float _e2678_ = frost_1_;
                                                float _e2680_ = filmWater;
                                                crust_1_ = metal::smoothstep(0.38, 0.78, _e2678_ + (0.16 * _e2680_));
                                                metal::float3 _e2685_ = c_8_;
                                                metal::float3 _e2690_ = global.fill;
                                                float _e2692_ = lit_7_;
                                                metal::float3 _e2694_ = global.beam;
                                                metal::float3 _e2698_ = global.roadFilm;
                                                float _e2700_ = crust_1_;
                                                float _e2703_ = global.shelter;
                                                c_8_ = metal::mix(_e2685_, metal::float3(0.75, 0.86, 0.97) * (_e2690_ + ((0.24 * _e2692_) * _e2694_)), metal::float3(((_e2698_.y * _e2700_) * (1.0 - _e2703_)) * 0.42));
                                            }
                                        }
                                        float _e2712_ = filmWater;
                                        alpha_2_ = metal::mix(0.24, 0.12, _e2712_);
                                        float _e2715_ = alpha_2_;
                                        float _e2717_ = pool_1_;
                                        alpha_2_ = metal::mix(_e2715_, 0.047, _e2717_);
                                        metal::float3 _e2719_ = n_6_;
                                        metal::float3 _e2720_ = global.light;
                                        metal::float3 _e2721_ = v_17_;
                                        metal::float3 _e2725_ = global.light;
                                        metal::float3 _e2726_ = v_17_;
                                        metal::float3 _e2728_ = global.light;
                                        metal::float3 _e2729_ = v_17_;
                                        nh_5_ = metal::clamp(metal::dot(_e2719_, _e2720_ - _e2721_) * metal::rsqrt(metal::max(0.00001, metal::dot(_e2725_ - _e2726_, _e2728_ - _e2729_))), 0.0, 1.0);
                                        metal::float3 _e2740_ = n_6_;
                                        metal::float3 _e2741_ = v_17_;
                                        nv_5_ = metal::max(0.06, metal::abs(metal::dot(_e2740_, _e2741_)));
                                        float _e2746_ = alpha_2_;
                                        float _e3125 = sq(_e2746_);
                                        float _e2751_ = alpha_2_;
                                        float _e3127 = sq(_e2751_);
                                        float _e2754_ = nh_5_;
                                        float _e3129 = sq(_e2754_);
                                        float _e3135 = sq(1.0 - ((1.0 - _e3127) * _e3129));
                                        ggx = _e3125 / (3.14159 * _e3135);
                                        float _e2762_ = nv_5_;
                                        float _e2763_ = alpha_2_;
                                        float _e2765_ = alpha_2_;
                                        float _e2767_ = nv_5_;
                                        float _e2771_ = facing_9_;
                                        float _e2773_ = alpha_2_;
                                        float _e2775_ = alpha_2_;
                                        float _e2777_ = facing_9_;
                                        smith_1_ = ((_e2762_ / (_e2763_ + ((1.0 - _e2765_) * _e2767_))) * _e2771_) / (_e2773_ + ((1.0 - _e2775_) * _e2777_));
                                        metal::float3 _e2782_ = c_8_;
                                        metal::float3 _e2783_ = global.glow;
                                        float _e2784_ = lit_7_;
                                        float _e2786_ = wet_3_;
                                        float _e2791_ = fresnel_2_;
                                        float _e2794_ = ggx;
                                        float _e2796_ = smith_1_;
                                        float _e2799_ = nv_5_;
                                        c_8_ = _e2782_ + (((_e2783_ * _e2784_) * _e2786_) * metal::min(0.94, (((0.019 + (0.16 * _e2791_)) * _e2794_) * _e2796_) / (4.0 * _e2799_)));
                                    }
                                }
                                metal::float4 _e2805_ = global.weather;
                                int _e2809_ = kind_1_;
                                int _e2812_ = kind_1_;
                                bool _e2816_ = roadway;
                                if (_e2805_.z > 0.01) {
                                    if (!((_e2809_ == 3))) {
                                        local_58 = _e2812_ == 4;
                                    } else {
                                        local_58 = true;
                                    }
                                    bool _e3204 = local_58;
                                    if (!(_e3204)) {
                                        local_59 = _e2816_;
                                    } else {
                                        local_59 = true;
                                    }
                                    bool _e3209 = local_59;
                                    local_57 = _e3209;
                                } else {
                                    local_57 = false;
                                }
                                bool _e3211 = local_57;
                                if (_e3211) {
                                    {
                                        metal::float4 _e2819_ = global.weather;
                                        metal::float3 _e2823_ = n_6_;
                                        layer_1_ = _e2819_.z * metal::smoothstep(0.36, 0.92, _e2823_.y);
                                        bool _e2828_ = roadway;
                                        if (_e2828_) {
                                            float _e2829_ = layer_1_;
                                            metal::float2 _e2832_ = uv_1_;
                                            layer_1_ = _e2829_ * metal::smoothstep(2.4, 4.6, metal::abs(_e2832_.x));
                                        }
                                        int _e2837_ = kind_1_;
                                        if (_e2837_ == 39) {
                                            float _e2840_ = layer_1_;
                                            metal::float3 _e2843_ = tint_1_;
                                            layer_1_ = _e2840_ * metal::smoothstep(1.0, 8.0, metal::abs(_e2843_.z));
                                        }
                                        metal::float3 _e2848_ = point_1_;
                                        metal::float3 _e2852_ = point_1_;
                                        float _e3257 = noise2_((_e2848_.xz * 0.057) + metal::float2(_e2852_.y * 0.029), grain_t, grain_s);
                                        drift_4_ = _e3257;
                                        bool _e2860_ = roadway;
                                        if (_e2860_) {
                                            float _e2863_ = drift_4_;
                                            local_36_ = metal::smoothstep(0.32, 0.63, _e2863_);
                                        } else {
                                            local_36_ = 0.5;
                                        }
                                        float _e2867_ = local_36_;
                                        bank_1_ = _e2867_;
                                        metal::float3 _e2869_ = c_8_;
                                        float _e2875_ = lit_7_;
                                        metal::float3 _e2876_ = global.beam;
                                        metal::float3 _e2882_ = global.fill;
                                        float _e2889_ = drift_4_;
                                        float _e2893_ = layer_1_;
                                        float _e2896_ = bank_1_;
                                        c_8_ = metal::mix(_e2869_, (metal::float3(0.82, 0.88, 0.95) * ((metal::float3(0.31) + ((_e2875_ * _e2876_) * 0.31)) + (_e2882_ * 0.51))) * (0.74 + (0.44 * _e2889_)), metal::float3(_e2893_ * (0.74 + (0.26 * _e2896_))));
                                    }
                                }
                                bool _e2902_ = roadway;
                                float _e2903_ = d_10_;
                                if (_e2902_) {
                                    local_60 = _e2903_ < 75.0;
                                } else {
                                    local_60 = false;
                                }
                                bool _e3309 = local_60;
                                if (_e3309) {
                                    {
                                        metal::float3 _e2907_ = point_1_;
                                        metal::float4 _e2909_ = global.headlamp;
                                        delta = _e2907_.xz - _e2909_.xy;
                                        metal::float2 _e2913_ = delta;
                                        metal::float4 _e2914_ = global.headlamp;
                                        metal::float3 _e2918_ = n_6_;
                                        along_2_ = metal::dot(_e2913_, _e2914_.zw) / metal::max(0.65, _e2918_.y);
                                        metal::float2 _e2923_ = delta;
                                        metal::float4 _e2924_ = global.headlamp;
                                        metal::float4 _e2927_ = global.headlamp;
                                        across_3_ = metal::abs(metal::dot(_e2923_, metal::float2(-(_e2924_.w), _e2927_.z)));
                                        float _e2933_ = along_2_;
                                        float _e2937_ = along_2_;
                                        axle_1_ = metal::min(metal::abs(_e2933_ + 0.428), metal::abs(_e2937_ - 0.582));
                                        float _e2946_ = across_3_;
                                        float _e3354 = sq(_e2946_ * 9.0);
                                        float _e2950_ = axle_1_;
                                        float _e3358 = sq(_e2950_ * 5.3);
                                        contact = 1.0 - metal::smoothstep(0.0, 1.0, _e3354 + _e3358);
                                        float _e2961_ = across_3_;
                                        float _e3368 = sq(_e2961_ * 1.85);
                                        float _e2965_ = along_2_;
                                        float _e3372 = sq(_e2965_ * 0.83);
                                        ambient_1_ = 1.0 - metal::smoothstep(0.0, 1.0, _e3368 + _e3372);
                                        metal::float3 _e2973_ = c_8_;
                                        float _e2976_ = ambient_1_;
                                        float _e2980_ = contact;
                                        c_8_ = _e2973_ * ((1.0 - (0.21 * _e2976_)) - (0.54 * _e2980_));
                                        metal::float3 _e2984_ = global.roadFilm;
                                        float _e2988_ = along_2_;
                                        float _e2993_ = along_2_;
                                        float _e2998_ = across_3_;
                                        if (_e2984_.x > 0.01) {
                                            local_61 = _e2988_ < -0.22;
                                        } else {
                                            local_61 = false;
                                        }
                                        bool _e3404 = local_61;
                                        if (_e3404) {
                                            local_62 = _e2993_ > -4.5;
                                        } else {
                                            local_62 = false;
                                        }
                                        bool _e3410 = local_62;
                                        if (_e3410) {
                                            local_63 = _e2998_ < 2.0;
                                        } else {
                                            local_63 = false;
                                        }
                                        bool _e3416 = local_63;
                                        if (_e3416) {
                                            {
                                                metal::float4 _e3002_ = global.headlamp;
                                                metal::float4 _e3005_ = global.headlamp;
                                                metal::float3 _e3008_ = n_6_;
                                                metal::float3 _e3013_ = n_6_;
                                                lamp = (_e3002_.xy - ((0.233 * _e3005_.zw) * _e3008_.y)) - (0.874 * _e3013_.xz);
                                                metal::float3 _e3018_ = global.eye;
                                                metal::float2 _e3020_ = lamp;
                                                ray_3_ = _e3018_.xz - _e3020_;
                                                metal::float3 _e3025_ = global.eye;
                                                metal::float3 _e3026_ = point_1_;
                                                metal::float3 _e3028_ = n_6_;
                                                t_4_ = 0.874 / (metal::max(0.04, metal::dot(_e3025_ - _e3026_, _e3028_)) + 0.874);
                                                metal::float3 _e3035_ = point_1_;
                                                metal::float2 _e3037_ = lamp;
                                                float _e3038_ = t_4_;
                                                metal::float2 _e3039_ = ray_3_;
                                                shift = _e3035_.xz - (_e3037_ + (_e3038_ * _e3039_));
                                                metal::float2 _e3044_ = ray_3_;
                                                metal::float2 _e3046_ = ray_3_;
                                                metal::float2 _e3047_ = ray_3_;
                                                axis_1_ = _e3044_ * metal::rsqrt(metal::max(0.001, metal::dot(_e3046_, _e3047_)));
                                                metal::float4 _e3054_ = global.headlamp;
                                                metal::float2 _e3057_ = axis_1_;
                                                behind = metal::max(0.0, metal::dot(-(_e3054_.zw), _e3057_));
                                                metal::float3 _e3063_ = point_1_;
                                                float _e3487 = noise2_(_e3063_.xz * 0.19, grain_t, grain_s);
                                                spread_1_ = metal::smoothstep(0.14, 0.86, _e3487);
                                                metal::float2 _e3070_ = shift;
                                                metal::float2 _e3071_ = axis_1_;
                                                metal::float2 _e3074_ = axis_1_;
                                                width_1_ = metal::abs(metal::dot(_e3070_, metal::float2(-(_e3071_.y), _e3074_.x)));
                                                float _e3083_ = width_1_;
                                                metal::float2 _e3085_ = shift;
                                                metal::float2 _e3086_ = axis_1_;
                                                streak_2_ = 1.0 - metal::smoothstep(0.0, 0.21, _e3083_ + (0.18 * metal::abs(metal::dot(_e3085_, _e3086_))));
                                                metal::float3 _e3094_ = global.roadFilm;
                                                float _e3097_ = global.shelter;
                                                float _e3100_ = spread_1_;
                                                float _e3102_ = streak_2_;
                                                float _e3104_ = behind;
                                                strength = (((_e3094_.x * (1.0 - _e3097_)) * _e3100_) * _e3102_) * _e3104_;
                                                metal::float3 _e3107_ = c_8_;
                                                float _e3112_ = strength;
                                                float _e3116_ = global.twilight;
                                                metal::float4 _e3120_ = global.weather;
                                                c_8_ = _e3107_ + ((metal::float3(0.58, 0.042, 0.008) * _e3112_) * ((0.21 + (0.69 * _e3116_)) + (0.1 * _e3120_.x)));
                                            }
                                        }
                                        float _e3126_ = global.shelter;
                                        metal::float3 _e3130_ = global.sky;
                                        metal::float3 _e3132_ = global.sky;
                                        night_1_ = metal::max(_e3126_, 1.0 - metal::smoothstep(0.09, 0.44, _e3130_.x + _e3132_.y));
                                        float _e3142_ = across_3_;
                                        float _e3143_ = along_2_;
                                        float _e3151_ = along_2_;
                                        float _e3157_ = along_2_;
                                        cone = ((1.0 - metal::smoothstep(0.04, 0.29, _e3142_ / metal::max(_e3143_, 1.0))) * metal::smoothstep(0.8, 4.0, _e3151_)) * (1.0 - metal::smoothstep(12.0, 34.0, _e3157_));
                                        metal::float3 _e3162_ = c_8_;
                                        float _e3167_ = cone;
                                        float _e3169_ = night_1_;
                                        c_8_ = _e3162_ + ((metal::float3(0.37, 0.406, 0.45) * _e3167_) * _e3169_);
                                    }
                                }
                                int _e3172_ = kind_1_;
                                float _e3175_ = global.twilight;
                                if (_e3172_ == 11) {
                                    local_64 = _e3175_ > 0.35;
                                } else {
                                    local_64 = false;
                                }
                                bool _e3614 = local_64;
                                if (_e3614) {
                                    metal::float3 _e3179_ = c_8_;
                                    metal::float3 _e3180_ = global.glow;
                                    metal::float3 _e3183_ = point_1_;
                                    float _e3191_ = global.twilight;
                                    c_8_ = _e3179_ + ((_e3180_ * (0.16 + (0.21 * metal::cos(_e3183_.y * 1.63)))) * _e3191_);
                                }
                                int _e3194_ = kind_1_;
                                if (_e3194_ == 23) {
                                    metal::float3 _e3197_ = c_8_;
                                    metal::float3 _e3198_ = tint_1_;
                                    float _e3200_ = global.twilight;
                                    c_8_ = _e3197_ + (_e3198_ * (0.46 + (_e3200_ * 1.8)));
                                }
                                int _e3206_ = kind_1_;
                                metal::float2 _e3209_ = uv_1_;
                                if (_e3206_ == 41) {
                                    local_65 = _e3209_.y > 2.0;
                                } else {
                                    local_65 = false;
                                }
                                bool _e3663 = local_65;
                                if (_e3663) {
                                    {
                                        metal::float2 _e3214_ = uv_1_;
                                        metal::float2 _e3219_ = uv_1_;
                                        flame = _e3214_.x * (1.0 - metal::smoothstep(4.0, 25.0, _e3219_.y));
                                        metal::float3 _e3225_ = c_8_;
                                        metal::float3 _e3226_ = tint_1_;
                                        float _e3233_ = flame;
                                        float _e3235_ = global.twilight;
                                        c_8_ = _e3225_ + ((_e3226_ * metal::float3(1.0, 0.646, 0.3)) * (0.19 + (_e3233_ * (0.57 + (_e3235_ * 1.73)))));
                                    }
                                }
                                int _e3243_ = kind_1_;
                                if (_e3243_ == 40) {
                                    {
                                        metal::float2 _e3246_ = uv_1_;
                                        radius_5_ = metal::length(_e3246_);
                                        float _e3249_ = radius_5_;
                                        if (_e3249_ > 0.99) {
                                            metal::discard_fragment();
                                        }
                                        float _e3253_ = radius_5_;
                                        float _e3254_ = metal::fwidth(_e3253_);
                                        edge_5_ = metal::max(0.012, _e3254_);
                                        metal::float2 _e3257_ = uv_1_;
                                        handle = metal::abs(metal::length(_e3257_ - metal::float2(0.358, -0.088)) - 0.151) - 0.047;
                                        metal::float2 _e3270_ = uv_1_;
                                        metal::float2 _e3283_ = uv_1_;
                                        cup = metal::max(metal::length((_e3270_ - metal::float2(-0.05, 0.066)) * metal::float2(1.0, 0.92)) - 0.419, _e3283_.y - 0.065);
                                        metal::float2 _e3289_ = uv_1_;
                                        metal::float2 _e3294_ = uv_1_;
                                        base_4_ = metal::max(metal::abs(_e3289_.x) - 0.529, metal::abs(_e3294_.y + 0.479) - 0.047);
                                        metal::float2 _e3303_ = uv_1_;
                                        metal::float2 _e3310_ = uv_1_;
                                        metal::float2 _e3315_ = uv_1_;
                                        float _e3321_ = (_e3310_.x + 0.108) + (0.037 * metal::sin(_e3315_.y * 13.0));
                                        steam_1_ = metal::max(metal::abs(_e3303_.y - 0.402) - 0.191, metal::abs((_e3321_ - (metal::floor(_e3321_ / 0.219) * 0.219)) - 0.109) - 0.036);
                                        float _e3334_ = steam_1_;
                                        metal::float2 _e3335_ = uv_1_;
                                        steam_1_ = metal::max(_e3334_, metal::abs(_e3335_.x) - 0.321);
                                        float _e3341_ = handle;
                                        float _e3342_ = cup;
                                        float _e3344_ = steam_1_;
                                        float _e3345_ = base_4_;
                                        ink_3_ = metal::min(metal::min(_e3341_, _e3342_), metal::min(_e3344_, _e3345_));
                                        float _e3350_ = edge_5_;
                                        float _e3352_ = edge_5_;
                                        float _e3353_ = ink_3_;
                                        float _e3354_ = radius_5_;
                                        white = 1.0 - metal::smoothstep(-(_e3350_), _e3352_, metal::min(_e3353_, metal::abs(_e3354_ - 0.864) - 0.036));
                                        metal::float3 _e3364_ = c_8_;
                                        metal::float3 _e3365_ = tint_1_;
                                        float _e3374_ = global.twilight;
                                        float _e3379_ = white;
                                        c_8_ = metal::mix(_e3364_ + (_e3365_ * 0.25), metal::float3(1.0, 0.937, 0.812) * (1.2 + (_e3374_ * 0.95)), metal::float3(_e3379_));
                                    }
                                }
                                int _e3382_ = kind_1_;
                                if (_e3382_ == 28) {
                                    metal::float3 _e3385_ = c_8_;
                                    metal::float3 _e3386_ = tint_1_;
                                    float _e3389_ = global.twilight;
                                    c_8_ = _e3385_ + (_e3386_ * (0.16 + (0.22 * _e3389_)));
                                }
                                int _e3394_ = kind_1_;
                                if (_e3394_ == 24) {
                                    {
                                        metal::float3 _e3397_ = point_1_;
                                        metal::float3 _e3399_ = n_6_;
                                        metal::float3 _e3401_ = n_6_;
                                        metal::float3 _e3408_ = point_1_;
                                        tile_1_ = metal::float2(metal::dot(_e3397_.xz, metal::float2(_e3399_.z, -(_e3401_.x))) * 0.38, _e3408_.y * 0.32);
                                        metal::float2 _e3414_ = tile_1_;
                                        cell_1_ = metal::floor(_e3414_);
                                        metal::float2 _e3417_ = tile_1_;
                                        f_1_ = metal::fract(_e3417_);
                                        metal::float2 _e3420_ = cell_1_;
                                        metal::float4 _e3429_ = grain_t.sample(grain_s, (_e3420_ + metal::float2(0.5)) / metal::float2(512.0), metal::bias(-8.0));
                                        seed = _e3429_;
                                        metal::float2 _e3431_ = tile_1_;
                                        metal::float2 _e3432_ = metal::fwidth(_e3431_);
                                        aa_6_ = _e3432_ + metal::float2(0.002);
                                        metal::float2 _e3439_ = aa_6_;
                                        metal::float2 _e3442_ = f_1_;
                                        metal::float2 _e3445_ = f_1_;
                                        mullion = metal::smoothstep(0.035, 0.035 + _e3439_.x, metal::min(_e3442_.x, 1.0 - _e3445_.x));
                                        metal::float2 _e3453_ = aa_6_;
                                        metal::float2 _e3456_ = f_1_;
                                        metal::float2 _e3461_ = aa_6_;
                                        metal::float2 _e3465_ = f_1_;
                                        spandrel = metal::smoothstep(0.22, 0.22 + _e3453_.y, _e3456_.y) * metal::smoothstep(0.02, 0.02 + _e3461_.y, 1.0 - _e3465_.y);
                                        float _e3471_ = mullion;
                                        float _e3472_ = spandrel;
                                        pane = _e3471_ * _e3472_;
                                        metal::float3 _e3475_ = n_6_;
                                        metal::float3 _e3478_ = n_6_;
                                        along_3_ = metal::normalize(metal::float3(_e3475_.z, 0.0, -(_e3478_.x)));
                                        metal::float3 _e3484_ = n_6_;
                                        metal::float3 _e3485_ = along_3_;
                                        metal::float4 _e3486_ = seed;
                                        metal::float4 _e3498_ = seed;
                                        gn = metal::normalize((_e3484_ + ((_e3485_ * (_e3486_.x - 0.5)) * 0.05)) + ((metal::float3(0.0, 1.0, 0.0) * (_e3498_.z - 0.5)) * 0.03));
                                        metal::float3 _e3508_ = v_17_;
                                        metal::float3 _e3509_ = gn;
                                        r_5_ = metal::reflect(_e3508_, _e3509_);
                                        metal::float3 _e3515_ = v_17_;
                                        metal::float3 _e3517_ = gn;
                                        fr = 0.04 + (0.96 * metal::pow(1.0 - metal::clamp(metal::dot(-(_e3515_), _e3517_), 0.0, 1.0), 5.0));
                                        metal::float3 _e3528_ = r_5_;
                                        metal::float3 _e3530_ = haze_11_;
                                        metal::float3 _e3986 = environment(_e3528_, 0.04, _e3530_, global, grain_t, ridge_t, ridge_s);
                                        reflection_3_ = _e3986 * metal::float3(0.55, 0.66, 0.7);
                                        metal::float3 _e3538_ = reflection_3_;
                                        metal::float3 _e3539_ = global.glow;
                                        float _e3540_ = lit_7_;
                                        metal::float3 _e3542_ = r_5_;
                                        metal::float3 _e3543_ = global.light;
                                        reflection_3_ = _e3538_ + (((_e3539_ * _e3540_) * metal::pow(metal::max(metal::dot(_e3542_, _e3543_), 0.0), 600.0)) * 6.0);
                                        metal::float4 _e3554_ = seed;
                                        metal::float4 _e3556_ = seed;
                                        blind = 1.0 - ((_e3554_.y * _e3556_.y) * 0.9);
                                        metal::float4 _e3569_ = seed;
                                        metal::float3 _e3574_ = global.fill;
                                        metal::float2 _e3579_ = f_1_;
                                        room = (metal::float3(0.028, 0.032, 0.036) * (0.6 + (0.8 * _e3569_.w))) + ((_e3574_ * 0.05) * metal::smoothstep(0.7, 1.0, _e3579_.y));
                                        metal::float3 _e3585_ = room;
                                        metal::float3 _e3590_ = global.fill;
                                        float _e3597_ = blind;
                                        float _e3598_ = blind;
                                        metal::float2 _e3599_ = aa_6_;
                                        metal::float2 _e3602_ = f_1_;
                                        metal::float4 _e3606_ = seed;
                                        room = metal::mix(_e3585_, metal::float3(0.36, 0.35, 0.33) * ((_e3590_ * 0.7) + metal::float3(0.25)), metal::float3(metal::smoothstep(_e3597_, _e3598_ + _e3599_.y, _e3602_.y) * metal::step(0.35, _e3606_.x)));
                                        metal::float4 _e3613_ = seed;
                                        enabled = metal::step(0.52, _e3613_.y);
                                        metal::float3 _e3617_ = room;
                                        metal::float4 _e3624_ = seed;
                                        float _e3629_ = global.twilight;
                                        float _e3630_ = enabled;
                                        room = metal::mix(_e3617_, metal::float3(1.0, 0.78, 0.48) * (0.6 + (0.5 * _e3624_.w)), metal::float3((_e3629_ * _e3630_) * 0.85));
                                        metal::float3 _e3636_ = room;
                                        metal::float3 _e3637_ = reflection_3_;
                                        float _e3639_ = fr;
                                        glass = metal::mix(_e3636_, _e3637_, metal::float3(metal::clamp(0.18 + (_e3639_ * 1.3), 0.0, 1.0)));
                                        metal::float3 _e3649_ = c_8_;
                                        metal::float3 _e3657_ = global.fill;
                                        frame_1_ = ((_e3649_ * 1.35) + metal::float3(0.03, 0.032, 0.035)) + (_e3657_ * 0.04);
                                        metal::float3 _e3662_ = frame_1_;
                                        metal::float3 _e3663_ = frame_1_;
                                        metal::float3 _e3666_ = reflection_3_;
                                        metal::float2 _e3674_ = f_1_;
                                        metal::float2 _e3680_ = f_1_;
                                        frame_1_ = metal::mix(_e3662_, metal::mix(_e3663_ * 0.55, _e3666_ * 0.35, metal::float3(0.5)), metal::float3(metal::smoothstep(0.06, 0.1, _e3674_.y) * (1.0 - metal::smoothstep(0.18, 0.22, _e3680_.y))));
                                        metal::float3 _e3687_ = frame_1_;
                                        metal::float3 _e3688_ = glass;
                                        float _e3689_ = pane;
                                        c_8_ = metal::mix(_e3687_, _e3688_, metal::float3(_e3689_));
                                    }
                                }
                                int _e3692_ = kind_1_;
                                if (_e3692_ == 12) {
                                    {
                                        metal::float3 _e3695_ = v_17_;
                                        metal::float3 _e3696_ = n_6_;
                                        r_6_ = metal::reflect(_e3695_, _e3696_);
                                        metal::float3 _e3703_ = r_6_;
                                        metal::float3 _e3705_ = haze_11_;
                                        metal::float3 _e4163 = environment(_e3703_, 0.19, _e3705_, global, grain_t, ridge_t, ridge_s);
                                        float _e3709_ = fresnel_2_;
                                        glass_1_ = metal::mix(metal::float3(0.047, 0.098, 0.152), _e4163, metal::float3(0.49 + (0.45 * _e3709_)));
                                        metal::float3 _e3715_ = glass_1_;
                                        float _e3720_ = global.twilight;
                                        float _e3723_ = fresnel_2_;
                                        c_8_ = metal::mix(_e3715_, metal::float3(1.16, 0.726, 0.281), metal::float3(_e3720_ * (0.81 - (0.31 * _e3723_))));
                                    }
                                }
                                int _e3729_ = kind_1_;
                                if (_e3729_ == 58) {
                                    {
                                        metal::float2 _e3732_ = uv_1_;
                                        grid = _e3732_ * 219.0;
                                        metal::float2 _e3736_ = grid;
                                        float _e3738_ = metal::fwidth(_e3736_.x);
                                        metal::float2 _e3739_ = grid;
                                        float _e3741_ = metal::fwidth(_e3739_.y);
                                        width_2_ = metal::max(_e3738_, _e3741_);
                                        metal::float2 _e3745_ = grid;
                                        metal::float2 _e3748_ = grid;
                                        float _e3750_ = metal::floor(_e3748_.y);
                                        grid.x = _e3745_.x + (0.5 * (_e3750_ - (metal::floor(_e3750_ / 2.0) * 2.0)));
                                        float _e3762_ = width_2_;
                                        metal::float2 _e3765_ = grid;
                                        hole = 1.0 - metal::smoothstep(0.13, 0.29 + (0.38 * _e3762_), metal::length(metal::fract(_e3765_) - metal::float2(0.5)));
                                        float _e3777_ = width_2_;
                                        metal::float3 _e3782_ = n_6_;
                                        blend = (1.0 - metal::smoothstep(0.42, 1.06, _e3777_)) * metal::smoothstep(0.5, 0.74, _e3782_.y);
                                        metal::float3 _e3787_ = c_8_;
                                        metal::float3 _e3788_ = global.fill;
                                        float _e3791_ = fresnel_2_;
                                        metal::float3 _e3797_ = global.glow;
                                        float _e3799_ = lit_7_;
                                        float _e3801_ = spec;
                                        float _e3808_ = hole;
                                        float _e3810_ = blend;
                                        float _e4260 = cavity(localPos_1_);
                                        c_8_ = (((_e3787_ + (_e3788_ * (0.051 + (0.089 * _e3791_)))) + (((0.14 * _e3797_) * _e3799_) * metal::pow(_e3801_, 14.0))) * (1.0 - ((0.83 * _e3808_) * _e3810_))) * _e4260;
                                    }
                                } else {
                                    int _e3816_ = kind_1_;
                                    int _e3819_ = kind_1_;
                                    if (!((_e3816_ == 56))) {
                                        local_66 = _e3819_ == 57;
                                    } else {
                                        local_66 = true;
                                    }
                                    bool _e4293 = local_66;
                                    if (_e4293) {
                                        {
                                            metal::float2 _e3823_ = uv_1_;
                                            float _e3825_ = metal::fwidth(_e3823_.x);
                                            pitch = _e3825_;
                                            metal::float2 _e3827_ = uv_1_;
                                            ridge_1_ = metal::abs(metal::fract(_e3827_.x) - 0.5);
                                            float _e3838_ = pitch;
                                            float _e3841_ = ridge_1_;
                                            seam_2_ = 1.0 - metal::smoothstep(0.018, 0.07 + (0.5 * _e3838_), _e3841_);
                                            float _e3848_ = pitch;
                                            contrast = 1.0 - metal::smoothstep(0.18, 0.85, _e3848_);
                                            metal::float3 _e3852_ = c_8_;
                                            metal::float3 _e3853_ = global.fill;
                                            float _e3855_ = fresnel_2_;
                                            metal::float3 _e3858_ = n_6_;
                                            metal::float3 _e3866_ = global.glow;
                                            float _e3868_ = lit_7_;
                                            float _e3870_ = spec;
                                            c_8_ = _e3852_ + ((_e3853_ * ((0.086 * _e3855_) + (0.038 * metal::max(_e3858_.y, 0.0)))) + (((0.084 * _e3866_) * _e3868_) * metal::pow(_e3870_, 14.0)));
                                            metal::float3 _e3876_ = c_8_;
                                            float _e3878_ = contrast;
                                            metal::float2 _e3881_ = uv_1_;
                                            float _e3887_ = seam_2_;
                                            c_8_ = _e3876_ * (1.0 + (_e3878_ * ((0.08 * metal::cos(6.2831855 * _e3881_.x)) - (0.32 * _e3887_))));
                                            metal::float3 _e3893_ = c_8_;
                                            float _e4368 = cavity(localPos_1_);
                                            c_8_ = _e3893_ * _e4368;
                                        }
                                    } else {
                                        int _e3896_ = kind_1_;
                                        int _e3899_ = kind_1_;
                                        int _e3903_ = kind_1_;
                                        int _e3906_ = kind_1_;
                                        if (!((_e3896_ == 8))) {
                                            local_67 = _e3899_ == 36;
                                        } else {
                                            local_67 = true;
                                        }
                                        bool _e4386 = local_67;
                                        if (!(_e4386)) {
                                            if (_e3903_ >= 42) {
                                                local_69 = _e3906_ <= 47;
                                            } else {
                                                local_69 = false;
                                            }
                                            bool _e4397 = local_69;
                                            local_68 = _e4397;
                                        } else {
                                            local_68 = true;
                                        }
                                        bool _e4399 = local_68;
                                        if (_e4399) {
                                            {
                                                int _e3911_ = kind_1_;
                                                if (_e3911_ == 45) {
                                                    {
                                                        metal::float2 _e3914_ = uv_1_;
                                                        metal::float3 _e3918_ = localPos_1_;
                                                        tread = (_e3914_.y * 141.0) + (metal::abs(_e3918_.x) * 520.0);
                                                        uint _e4417 = actorSlot(draw, actorVarying_1_);
                                                        metal::float3 _e3925_ = actors[_e4417].flutter;
                                                        float _e3929_ = tread;
                                                        float _e3930_ = metal::fwidth(_e3929_);
                                                        motion = metal::max(_e3925_.x, metal::smoothstep(0.8, 3.14, _e3930_));
                                                        metal::float3 _e3934_ = c_8_;
                                                        metal::float3 _e3935_ = global.fill;
                                                        float _e3939_ = motion;
                                                        float _e3942_ = tread;
                                                        float _e3947_ = fresnel_2_;
                                                        c_8_ = _e3934_ + (_e3935_ * ((0.052 + ((0.036 * (1.0 - _e3939_)) * metal::cos(_e3942_))) + (0.062 * _e3947_)));
                                                        metal::float3 _e3952_ = c_8_;
                                                        metal::float3 _e3954_ = global.roadFilm;
                                                        metal::float3 _e3957_ = global.glow;
                                                        float _e3959_ = lit_7_;
                                                        float _e3961_ = spec;
                                                        c_8_ = _e3952_ + ((((0.21 * _e3954_.x) * _e3957_) * _e3959_) * metal::pow(_e3961_, 22.0));
                                                    }
                                                } else {
                                                    {
                                                        metal::float3 _e3966_ = c_8_;
                                                        metal::float3 _e3967_ = n_6_;
                                                        metal::float3 _e3968_ = v_17_;
                                                        float _e3969_ = facing_9_;
                                                        float _e3970_ = lit_7_;
                                                        metal::float3 _e3971_ = haze_11_;
                                                        metal::float3 _e4472 = lacquer(_e3966_, _e3967_, _e3968_, _e3969_, _e3970_, _e3971_, draw, actors, actorVarying_1_, global, grain_t, ridge_t, ridge_s, tint_1_, localPos_1_, uv_1_, kind_1_, _buffer_sizes);
                                                        c_8_ = _e4472;
                                                        int _e3973_ = kind_1_;
                                                        int _e3976_ = kind_1_;
                                                        if (!((_e3973_ == 43))) {
                                                            local_70 = _e3976_ == 44;
                                                        } else {
                                                            local_70 = true;
                                                        }
                                                        bool _e4485 = local_70;
                                                        if (_e4485) {
                                                            {
                                                                metal::float2 _e3982_ = uv_1_;
                                                                uint _e4489 = actorSlot(draw, actorVarying_1_);
                                                                metal::float3 _e3984_ = actors[_e4489].flutter;
                                                                moving = metal::smoothstep(0.03, 0.25, _e3982_.x * _e3984_.x);
                                                                metal::float3 _e3989_ = c_8_;
                                                                metal::float3 _e3990_ = global.fill;
                                                                int _e3991_ = kind_1_;
                                                                if (_e3991_ == 43) {
                                                                    local_37_ = 0.46;
                                                                } else {
                                                                    local_37_ = 0.29;
                                                                }
                                                                float _e3997_ = local_37_;
                                                                float _e3999_ = moving;
                                                                int _e4000_ = kind_1_;
                                                                if (_e4000_ == 43) {
                                                                    local_38_ = 0.94;
                                                                } else {
                                                                    local_38_ = 0.48;
                                                                }
                                                                float _e4006_ = local_38_;
                                                                c_8_ = metal::mix(_e3989_, _e3990_ * _e3997_, metal::float3(_e3999_ * _e4006_));
                                                            }
                                                        }
                                                        int _e4010_ = kind_1_;
                                                        int _e4013_ = kind_1_;
                                                        metal::float3 _e4017_ = tint_1_;
                                                        metal::float3 _e4022_ = tint_1_;
                                                        if (!((_e4010_ == 8))) {
                                                            local_71 = _e4013_ == 44;
                                                        } else {
                                                            local_71 = true;
                                                        }
                                                        bool _e4538 = local_71;
                                                        if (_e4538) {
                                                            local_72 = _e4017_.x > 0.96;
                                                        } else {
                                                            local_72 = false;
                                                        }
                                                        bool _e4545 = local_72;
                                                        if (_e4545) {
                                                            local_73 = _e4022_.y < 0.04;
                                                        } else {
                                                            local_73 = false;
                                                        }
                                                        bool _e4552 = local_73;
                                                        if (_e4552) {
                                                            metal::float3 _e4027_ = c_8_;
                                                            c_8_ = _e4027_ + metal::float3(0.75, 0.062, 0.01);
                                                        }
                                                    }
                                                }
                                                metal::float3 _e4033_ = c_8_;
                                                float _e4560 = cavity(localPos_1_);
                                                c_8_ = _e4033_ * _e4560;
                                            }
                                        } else {
                                            int _e4036_ = kind_1_;
                                            if (_e4036_ == 64) {
                                                {
                                                    metal::float2 _e4039_ = uv_1_;
                                                    metal::float2 _e4042_ = uv_1_;
                                                    metal::float2 _e4048_ = uv_1_;
                                                    metal::float2 _e4052_ = uv_1_;
                                                    wisp_1_ = ((_e4039_.x + (0.14 * _e4042_.y)) + (0.003 * metal::sin((106.0 * _e4048_.x) + (41.0 * _e4052_.y)))) * 1690.0;
                                                    float _e4065_ = wisp_1_;
                                                    float _e4066_ = metal::fwidth(_e4065_);
                                                    detail_1_ = 1.0 - metal::smoothstep(0.57, 3.73, _e4066_);
                                                    metal::float3 _e4070_ = c_8_;
                                                    float _e4073_ = detail_1_;
                                                    float _e4075_ = wisp_1_;
                                                    float _e4079_ = wisp_1_;
                                                    c_8_ = _e4070_ * (0.88 + ((0.19 * _e4073_) * (metal::sin(_e4075_) + (0.52 * metal::sin(0.617 * _e4079_)))));
                                                    metal::float3 _e4087_ = c_8_;
                                                    metal::float3 _e4089_ = global.glow;
                                                    float _e4091_ = lit_7_;
                                                    float _e4093_ = spec;
                                                    metal::float3 _e4098_ = global.fill;
                                                    float _e4100_ = fresnel_2_;
                                                    c_8_ = _e4087_ + ((((0.037 * _e4089_) * _e4091_) * metal::pow(_e4093_, 11.0)) + ((0.055 * _e4098_) * _e4100_));
                                                    metal::float3 _e4104_ = c_8_;
                                                    float _e4638 = cavity(localPos_1_);
                                                    c_8_ = _e4104_ * _e4638;
                                                }
                                            } else {
                                                int _e4107_ = kind_1_;
                                                int _e4110_ = kind_1_;
                                                int _e4114_ = kind_1_;
                                                int _e4118_ = kind_1_;
                                                if (!((_e4107_ == 14))) {
                                                    local_74 = _e4110_ == 15;
                                                } else {
                                                    local_74 = true;
                                                }
                                                bool _e4656 = local_74;
                                                if (!(_e4656)) {
                                                    local_75 = _e4114_ == 17;
                                                } else {
                                                    local_75 = true;
                                                }
                                                bool _e4663 = local_75;
                                                if (!(_e4663)) {
                                                    local_76 = _e4118_ == 33;
                                                } else {
                                                    local_76 = true;
                                                }
                                                bool _e4670 = local_76;
                                                if (_e4670) {
                                                    {
                                                        float _e4122_ = lit_7_;
                                                        float _e4125_ = sun_6_;
                                                        edge_6_ = _e4122_ * (0.42 + (0.76 * _e4125_));
                                                        metal::float3 _e4130_ = c_8_;
                                                        float _e4131_ = fresnel_2_;
                                                        metal::float3 _e4133_ = global.fill;
                                                        float _e4136_ = edge_6_;
                                                        metal::float3 _e4138_ = global.glow;
                                                        c_8_ = _e4130_ + (_e4131_ * ((0.098 * _e4133_) + ((0.184 * _e4136_) * _e4138_)));
                                                        int _e4143_ = kind_1_;
                                                        if (_e4143_ == 15) {
                                                            {
                                                                metal::float3 _e4146_ = c_8_;
                                                                float _e4152_ = facing_9_;
                                                                float _e4155_ = sun_6_;
                                                                float _e4157_ = lit_7_;
                                                                c_8_ = _e4146_ + (((metal::float3(0.124, 0.05, 0.036) * (1.0 - _e4152_)) * _e4155_) * _e4157_);
                                                                metal::float3 _e4160_ = c_8_;
                                                                metal::float3 _e4161_ = global.glow;
                                                                float _e4162_ = lit_7_;
                                                                metal::float4 _e4166_ = global.weather;
                                                                float _e4171_ = spec;
                                                                c_8_ = _e4160_ + (((_e4161_ * _e4162_) * (0.029 + (0.058 * _e4166_.x))) * metal::pow(_e4171_, 17.0));
                                                            }
                                                        } else {
                                                            {
                                                                metal::float3 _e4176_ = c_8_;
                                                                int _e4177_ = kind_1_;
                                                                if (_e4177_ == 14) {
                                                                    local_39_ = 0.028;
                                                                } else {
                                                                    local_39_ = 0.052;
                                                                }
                                                                float _e4183_ = local_39_;
                                                                metal::float3 _e4184_ = global.glow;
                                                                float _e4186_ = lit_7_;
                                                                float _e4188_ = spec;
                                                                c_8_ = _e4176_ + (((_e4183_ * _e4184_) * _e4186_) * metal::pow(_e4188_, 9.0));
                                                                int _e4193_ = kind_1_;
                                                                if (_e4193_ == 17) {
                                                                    {
                                                                        metal::float2 _e4196_ = uv_1_;
                                                                        metal::float2 _e4200_ = uv_1_;
                                                                        fibre = (_e4196_.x * 1160.0) + (_e4200_.y * 94.0);
                                                                        float _e4209_ = fibre;
                                                                        float _e4210_ = metal::fwidth(_e4209_);
                                                                        weave = 1.0 - metal::smoothstep(0.46, 2.73, _e4210_);
                                                                        metal::float2 _e4214_ = uv_1_;
                                                                        metal::float2 _e4217_ = uv_1_;
                                                                        metal::float2 _e4224_ = uv_1_;
                                                                        metal::float2 _e4228_ = uv_1_;
                                                                        uint _e4783 = actorSlot(draw, actorVarying_1_);
                                                                        metal::float3 _e4236_ = actors[_e4783].flutter;
                                                                        crease_1_ = ((_e4214_.y - (0.32 * metal::abs(_e4217_.x))) + (0.013 * metal::sin((28.0 * _e4224_.x) + (13.0 * _e4228_.y)))) + (0.0026 * _e4236_.z);
                                                                        metal::float2 _e4241_ = uv_1_;
                                                                        metal::float2 _e4251_ = uv_1_;
                                                                        tension = metal::exp(-(metal::abs(_e4241_.y - 0.042)) * 25.0) + (0.76 * metal::exp(-(metal::abs(_e4251_.y - 0.23)) * 26.0));
                                                                        float _e4263_ = tension;
                                                                        metal::float2 _e4268_ = uv_1_;
                                                                        tension = _e4263_ * (0.34 + (0.66 * metal::smoothstep(0.026, 0.11, metal::abs(_e4268_.x))));
                                                                        float _e4275_ = crease_1_;
                                                                        float _e4280_ = crease_1_;
                                                                        fold = metal::sin(_e4275_ * 183.0) + (0.63 * metal::sin((_e4280_ * 339.0) + 0.82));
                                                                        float _e4292_ = crease_1_;
                                                                        float _e4293_ = metal::fwidth(_e4292_);
                                                                        filtered = 1.0 - metal::smoothstep(0.003, 0.011, _e4293_);
                                                                        metal::float3 _e4297_ = c_8_;
                                                                        float _e4300_ = weave;
                                                                        float _e4302_ = fibre;
                                                                        float _e4307_ = fold;
                                                                        float _e4309_ = tension;
                                                                        uint _e4870 = actorSlot(draw, actorVarying_1_);
                                                                        metal::float3 _e4313_ = actors[_e4870].flutter;
                                                                        float _e4318_ = filtered;
                                                                        c_8_ = _e4297_ * ((0.987 + ((0.039 * _e4300_) * metal::cos(_e4302_))) + ((((0.094 * _e4307_) * _e4309_) * (1.0 - (0.32 * _e4313_.z))) * _e4318_));
                                                                        metal::float3 _e4322_ = c_8_;
                                                                        metal::float3 _e4323_ = global.fill;
                                                                        float _e4326_ = fresnel_2_;
                                                                        float _e4332_ = weave;
                                                                        float _e4334_ = fibre;
                                                                        c_8_ = _e4322_ + (((_e4323_ * 0.036) * metal::pow(_e4326_, 0.62)) * (0.68 + ((0.32 * _e4332_) * metal::cos(_e4334_))));
                                                                        metal::float3 _e4340_ = c_8_;
                                                                        metal::float4 _e4342_ = global.weather;
                                                                        c_8_ = _e4340_ * (1.0 - (_e4342_.x * 0.092));
                                                                    }
                                                                }
                                                            }
                                                        }
                                                        metal::float3 _e4348_ = c_8_;
                                                        float _e4924 = cavity(localPos_1_);
                                                        c_8_ = _e4348_ * _e4924;
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    int _e4351_ = kind_1_;
    int _e4354_ = kind_1_;
    metal::float2 _e4358_ = uv_1_;
    metal::float3 _e4363_ = point_1_;
    if (!((_e4351_ == 3))) {
        local_77 = _e4354_ == 4;
    } else {
        local_77 = true;
    }
    bool _e4942 = local_77;
    if (_e4942) {
        local_78 = _e4358_.x < 0.0;
    } else {
        local_78 = false;
    }
    bool _e4949 = local_78;
    if (_e4949) {
        local_79 = _e4363_.y > 150.0;
    } else {
        local_79 = false;
    }
    bool _e4956 = local_79;
    if (_e4956) {
        {
            metal::float3 _e4368_ = point_1_;
            metal::float3 _e4370_ = global.vent;
            offset = _e4368_.xz - _e4370_.xz;
            metal::float2 _e4374_ = offset;
            r_7_ = metal::length(_e4374_);
            float _e4377_ = r_7_;
            if (_e4377_ < 900.0) {
                {
                    float _e4380_ = r_7_;
                    phase_1_ = (_e4380_ - 280.0) * 0.012;
                    float _e4388_ = phase_1_;
                    float _e4393_ = phase_1_;
                    bend = (0.16 + (0.043 * metal::sin(_e4388_))) + (0.024 * metal::sin(_e4393_ * 2.7));
                    metal::float2 _e4400_ = offset;
                    metal::float2 _e4402_ = offset;
                    float _e4407_ = bend;
                    angle = metal::atan2(_e4400_.y, _e4402_.x + 0.00001) - _e4407_;
                    float _e4410_ = angle;
                    float _e4420_ = r_7_;
                    across_4_ = ((metal::fract((_e4410_ * 1.2732395) + 0.5) - 0.5) * 0.7853982) * _e4420_;
                    metal::float2 _e4424_ = offset;
                    float _e5012 = noise2_(0.004 * _e4424_, grain_t, grain_s);
                    rock_1_ = _e5012;
                    float _e4428_ = across_4_;
                    float _e4430_ = rock_1_;
                    channel = metal::abs(_e4428_ + (16.0 * (_e4430_ - 0.5)));
                    float _e4439_ = rock_1_;
                    float _e4445_ = r_7_;
                    width_3_ = (9.0 + (17.0 * _e4439_)) * (1.0 - metal::smoothstep(300.0, 825.0, _e4445_));
                    float _e4451_ = width_3_;
                    float _e4454_ = width_3_;
                    float _e4457_ = channel;
                    hot = 1.0 - metal::smoothstep(_e4451_ * 0.46, _e4454_ + 1.0, _e4457_);
                    float _e4461_ = channel;
                    float _e4465_ = phase_1_;
                    float _e4468_ = rock_1_;
                    split = metal::abs((_e4461_ - 24.0) - (14.0 * metal::sin((_e4465_ * 1.73) + _e4468_)));
                    float _e4475_ = hot;
                    float _e4479_ = split;
                    float _e4484_ = rock_1_;
                    hot = metal::max(_e4475_, (1.0 - metal::smoothstep(0.0, 5.0, _e4479_)) * metal::smoothstep(0.32, 0.61, _e4484_));
                    float _e4489_ = width_3_;
                    float _e4490_ = width_3_;
                    float _e4495_ = channel;
                    margin = 1.0 - metal::smoothstep(_e4489_, (_e4490_ * 2.7) + 12.0, _e4495_);
                    float _e4502_ = r_7_;
                    float _e4504_ = rock_1_;
                    rim_2_ = 1.0 - metal::smoothstep(257.0, 368.0, _e4502_ + (32.0 * _e4504_));
                    float _e4510_ = r_7_;
                    float _e4513_ = global.time;
                    float _e4517_ = across_4_;
                    float _e4520_ = rock_1_;
                    float _e5106 = noise2_(metal::float2((_e4510_ * 0.005) - (_e4513_ * 0.014), (_e4517_ * 0.012) + (_e4520_ * 0.06)), grain_t, grain_s);
                    vein = _e5106;
                    float _e4529_ = vein;
                    float _e4532_ = rock_1_;
                    core = metal::smoothstep(0.29, 0.68, (_e4529_ * 0.79) + (_e4532_ * 0.21));
                    float _e4538_ = rim_2_;
                    float _e4539_ = hot;
                    float _e4544_ = r_7_;
                    heat_1_ = metal::max(_e4538_, _e4539_) * (1.0 - metal::smoothstep(700.0, 842.0, _e4544_));
                    metal::float3 _e4549_ = c_8_;
                    metal::float3 _e4558_ = point_1_;
                    c_8_ = _e4549_ * metal::mix(metal::float3(1.0), metal::float3(0.77, 0.54, 0.47), metal::float3(metal::smoothstep(190.0, 595.0, _e4558_.y)));
                    metal::float3 _e4564_ = c_8_;
                    float _e4569_ = margin;
                    float _e4571_ = rim_2_;
                    float _e4578_ = r_7_;
                    c_8_ = _e4564_ + ((metal::float3(0.45, 0.076, 0.009) * (_e4569_ + (0.55 * _e4571_))) * (1.0 - metal::smoothstep(480.0, 864.0, _e4578_)));
                    metal::float3 _e4583_ = c_8_;
                    float _e4592_ = core;
                    float _e4595_ = heat_1_;
                    float _e4598_ = core;
                    c_8_ = metal::mix(_e4583_, metal::float3(1.35, 0.12, 0.01) + (metal::float3(0.8, 0.64, 0.095) * _e4592_), metal::float3(_e4595_ * (0.48 + (0.52 * _e4598_))));
                }
            }
        }
    }
    metal::float2 _e4604_ = global.lavaLight;
    int _e4608_ = kind_1_;
    float _e4612_ = d_10_;
    if (_e4604_.x > 0.0) {
        local_80 = _e4608_ != 68;
    } else {
        local_80 = false;
    }
    bool _e5197 = local_80;
    if (_e5197) {
        local_81 = _e4612_ < 138.0;
    } else {
        local_81 = false;
    }
    bool _e5203 = local_81;
    if (_e5203) {
        {
            float _e4619_ = d_10_;
            spread_2_ = 1.0 - metal::smoothstep(18.0, 138.0, _e4619_);
            metal::float3 _e4623_ = point_1_;
            metal::float4 _e4625_ = global.headlamp;
            delta_1_ = _e4623_.xz - _e4625_.xy;
            metal::float2 _e4629_ = delta_1_;
            metal::float4 _e4630_ = global.headlamp;
            metal::float4 _e4633_ = global.headlamp;
            metal::float2 _e4637_ = global.lavaLight;
            side_1_ = metal::dot(_e4629_, metal::float2(-(_e4630_.w), _e4633_.z)) * _e4637_.y;
            float _e4644_ = side_1_;
            float _e4648_ = side_1_;
            float _e4651_ = global.tube;
            facing_10_ = metal::mix(metal::smoothstep(-4.0, 6.0, _e4644_), metal::smoothstep(0.0, 7.0, metal::abs(_e4648_)), _e4651_);
            metal::float2 _e4654_ = global.lavaLight;
            float _e4656_ = spread_2_;
            float _e4660_ = facing_10_;
            warm = (_e4654_.x * _e4656_) * (0.34 + (0.66 * _e4660_));
            metal::float3 _e4665_ = c_8_;
            float _e4670_ = warm;
            float _e4675_ = global.time;
            metal::float3 _e4677_ = point_1_;
            c_8_ = _e4665_ + ((metal::float3(0.25, 0.061, 0.009) * _e4670_) * (0.76 + (0.24 * metal::sin((0.73 * _e4675_) + _e4677_.y))));
            float _e4685_ = d_10_;
            float _e4688_ = facing_10_;
            if (_e4685_ > 5.0) {
                local_82 = _e4688_ > 0.36;
            } else {
                local_82 = false;
            }
            bool _e5292 = local_82;
            if (_e5292) {
                {
                    metal::float3 _e4692_ = point_1_;
                    float _e4699_ = global.time;
                    float _e5306 = noise2_((_e4692_.xz * 0.014) + metal::float2(0.0, -0.013 * _e4699_), grain_t, grain_s);
                    veil_1_ = _e5306;
                    metal::float3 _e4705_ = c_8_;
                    float _e4710_ = warm;
                    float _e4714_ = veil_1_;
                    float _e4719_ = d_10_;
                    c_8_ = _e4705_ + (((metal::float3(0.183, 0.1, 0.053) * _e4710_) * metal::smoothstep(0.35, 0.72, _e4714_)) * metal::smoothstep(5.0, 35.0, _e4719_));
                }
            }
        }
    }
    float _e4723_ = global.tube;
    int _e4726_ = kind_1_;
    int _e4730_ = kind_1_;
    if (_e4723_ > 0.0) {
        local_83 = _e4726_ != 67;
    } else {
        local_83 = false;
    }
    bool _e5339 = local_83;
    if (_e5339) {
        local_84 = _e4730_ != 68;
    } else {
        local_84 = false;
    }
    bool _e5345 = local_84;
    if (_e5345) {
        {
            float _e4734_ = global.tube;
            float _e4738_ = d_10_;
            lit_8_ = _e4734_ * (1.0 - metal::smoothstep(54.0, 225.0, _e4738_));
            metal::float3 _e4743_ = c_8_;
            metal::float3 _e4744_ = c_8_;
            float _e4755_ = lit_8_;
            c_8_ = metal::mix(_e4743_, (_e4744_ * metal::float3(0.93, 0.72, 0.68)) + metal::float3(0.047, 0.019, 0.011), metal::float3(_e4755_));
        }
    }
    metal::float3 _e4761_ = point_1_;
    float _e4771_ = global.twilight;
    metal::float4 _e4775_ = global.weather;
    air_1_ = ((0.000118 + (0.000226 * metal::exp(-(metal::max(0.0, _e4761_.y)) / 462.0))) + (0.000075 * _e4771_)) + (0.0026 * _e4775_.y);
    metal::float3 _e4782_ = point_1_;
    metal::float3 _e4784_ = global.eye;
    valleyMist = metal::clamp(0.65 - (0.0011 * (_e4782_.y - _e4784_.y)), 0.0, 1.0);
    float _e4794_ = d_10_;
    float _e4796_ = air_1_;
    float _e4798_ = global.front;
    float _e4800_ = valleyMist;
    fog = 1.0 - metal::exp(-(_e4794_) * (_e4796_ + ((0.00023 * _e4798_) * _e4800_)));
    metal::float4 _e4807_ = global.stormBank;
    float _e4811_ = d_10_;
    if (_e4807_.w > 0.01) {
        local_85 = _e4811_ > 180.0;
    } else {
        local_85 = false;
    }
    bool _e5439 = local_85;
    if (_e5439) {
        {
            metal::float3 _e4815_ = point_1_;
            metal::float3 _e4817_ = global.eye;
            metal::float4 _e4820_ = global.stormBank;
            metal::float4 _e4823_ = global.stormBank;
            into = metal::dot(_e4815_.xz - _e4817_.xz, _e4820_.xy) - _e4823_.z;
            float _e4830_ = into;
            metal::float4 _e4832_ = global.stormBank;
            veil_2_ = metal::smoothstep(-170.0, 720.0, _e4830_) * _e4832_.w;
            float _e4836_ = fog;
            float _e4837_ = veil_2_;
            float _e4839_ = fog;
            fog = _e4836_ + ((_e4837_ * (1.0 - _e4839_)) * 0.75);
            metal::float3 _e4845_ = haze_11_;
            metal::float3 _e4846_ = haze_11_;
            float _e4852_ = veil_2_;
            haze_11_ = metal::mix(_e4845_, _e4846_ * metal::float3(0.61, 0.68, 0.77), metal::float3(_e4852_));
        }
    }
    float _e4855_ = fog;
    float _e4859_ = d_10_;
    float _e4863_ = global.tube;
    fog = metal::mix(_e4855_, 1.0 - metal::exp(-0.007 * _e4859_), _e4863_);
    metal::float3 _e4865_ = haze_11_;
    float _e4870_ = global.tube;
    haze_11_ = metal::mix(_e4865_, metal::float3(0.094, 0.057, 0.062), metal::float3(_e4870_));
    metal::float3 _e4873_ = c_8_;
    metal::float3 _e4874_ = haze_11_;
    float _e4875_ = fog;
    c_8_ = metal::mix(_e4873_, _e4874_, metal::float3(metal::clamp(_e4875_, 0.0, 0.946)));
    metal::float3 _e4881_ = global.eye;
    metal::float3 _e4885_ = point_1_;
    float _e4890_ = d_10_;
    float _e4894_ = global.detailLevel;
    if (_e4881_.y > 1190.0) {
        local_86 = _e4885_.y < 1250.0;
    } else {
        local_86 = false;
    }
    bool _e5533 = local_86;
    if (_e5533) {
        local_87 = _e4890_ > 210.0;
    } else {
        local_87 = false;
    }
    bool _e5539 = local_87;
    if (_e5539) {
        local_88 = _e4894_ > 0.5;
    } else {
        local_88 = false;
    }
    bool _e5545 = local_88;
    if (_e5545) {
        {
            metal::float3 _e4898_ = global.eye;
            metal::float3 _e4903_ = global.eye;
            metal::float3 _e4905_ = point_1_;
            h_7_ = metal::clamp((_e4898_.y - 1110.0) / metal::max(1.0, _e4903_.y - _e4905_.y), 0.0, 1.0);
            metal::float3 _e4914_ = global.eye;
            metal::float3 _e4916_ = point_1_;
            float _e4918_ = h_7_;
            float _e4923_ = global.time;
            q_12_ = (metal::mix(_e4914_.xz, _e4916_.xz, metal::float2(_e4918_)) * 0.00036) + (_e4923_ * metal::float2(0.00019, 0.0001));
            metal::float2 _e4930_ = q_12_;
            float _e5587 = noise2_(_e4930_, grain_t, grain_s);
            metal::float2 _e4935_ = q_12_;
            float _e5591 = noise2_(_e4935_ * 3.1, grain_t, grain_s);
            metal::float2 _e4942_ = q_12_;
            float _e5595 = noise2_(_e4942_ * 9.2, grain_t, grain_s);
            top = ((_e5587 * 0.65) + (0.23 * _e5591)) + (0.12 * _e5595);
            float _e4951_ = top;
            float _e4953_ = global.front;
            metal::float3 _e4959_ = global.eye;
            density_3_ = metal::smoothstep(0.28, 0.62, _e4951_ + (0.17 * _e4953_)) * metal::smoothstep(1190.0, 1510.0, _e4959_.y);
            metal::float3 _e4964_ = haze_11_;
            metal::float3 _e4965_ = global.fill;
            metal::float3 _e4968_ = global.glow;
            float _e4972_ = top;
            cap_1_ = metal::mix(_e4964_, (_e4965_ * 0.88) + (_e4968_ * 0.44), metal::float3(_e4972_));
            metal::float3 _e4976_ = c_8_;
            metal::float3 _e4977_ = cap_1_;
            float _e4978_ = density_3_;
            metal::float3 _e4982_ = point_1_;
            float _e4989_ = d_10_;
            c_8_ = metal::mix(_e4976_, _e4977_, metal::float3((_e4978_ * (1.0 - metal::smoothstep(890.0, 1250.0, _e4982_.y))) * metal::smoothstep(210.0, 510.0, _e4989_)));
        }
    }
    metal::float3 _e4994_ = c_8_;
    metal::float3 _e4995_ = global.glow;
    float _e4997_ = sun_6_;
    float _e5002_ = sun_6_;
    float _e5010_ = d_10_;
    c_8_ = _e4994_ + ((_e4995_ * ((0.093 * metal::pow(_e4997_, 15.0)) + (0.308 * metal::pow(_e5002_, 180.0)))) * metal::smoothstep(2.0, 140.0, _e5010_));
    metal::float3 _e5014_ = c_8_;
    metal::float3 _e5015_ = v_17_;
    float _e5016_ = d_10_;
    float _e5017_ = sun_6_;
    metal::float3 _e5682 = shafts(_e5015_, _e5016_, _e5017_, global, occlusion_t, occlusion_s);
    c_8_ = _e5014_ + _e5682;
    float _e5020_ = marine;
    if (_e5020_ > 0.0) {
        metal::float3 _e5023_ = c_8_;
        metal::float3 _e5024_ = v_17_;
        float _e5025_ = sun_6_;
        metal::float3 _e5026_ = haze_11_;
        metal::float3 _e5691 = skyColour(_e5024_, _e5025_, _e5026_, global, grain_t, grain_s);
        float _e5028_ = marine;
        c_8_ = metal::mix(_e5023_, _e5691, metal::float3(_e5028_));
    }
    metal::float3 _e5031_ = c_8_;
    metal::float3 _e5032_ = v_17_;
    float _e5033_ = d_10_;
    metal::float3 _e5698 = plume(_e5031_, _e5032_, _e5033_, global, grain_t, grain_s);
    metal::float3 _e5699 = film(_e5698, global);
    float _e5700 = actorFade(draw, actors, actorVarying_1_, _buffer_sizes);
    pixel = metal::float4(_e5699.x, _e5699.y, _e5699.z, _e5700);
    return;
}

struct main_Input {
    metal::float3 point [[user(loc0), center_perspective]];
    metal::float3 N [[user(loc1), center_perspective]];
    metal::float3 tint [[user(loc2), center_perspective]];
    metal::float3 localPos [[user(loc3), center_perspective]];
    metal::float2 uv [[user(loc4), center_perspective]];
    int kind [[user(loc5), flat]];
    uint actorVarying [[user(loc6), flat]];
};
struct main_Output {
    metal::float4 pixel [[color(0)]];
};
}
fragment model_fragment::main_Output model_fragment_main(
  model_fragment::main_Input varyings [[stage_in]]
, constant model_fragment::Draw& draw [[buffer(1)]]
, device model_fragment::type_12 const& actors [[buffer(2)]]
, constant model_fragment::Scene& global [[buffer(3)]]
, metal::texture2d<float, metal::access::sample> grain_t [[texture(0)]]
, metal::sampler grain_s [[sampler(0)]]
, metal::texture2d<float, metal::access::sample> forest_t [[texture(1)]]
, metal::sampler forest_s [[sampler(1)]]
, metal::texture2d<float, metal::access::sample> ridge_t [[texture(2)]]
, metal::sampler ridge_s [[sampler(2)]]
, metal::depth2d<float, metal::access::sample> occlusion_t [[texture(3)]]
, metal::sampler occlusion_s [[sampler(3)]]
, constant model_fragment::_mslBufferSizes& _buffer_sizes [[buffer(4)]]
) {
    using namespace model_fragment;
    uint actorVarying_1_ = {};
    metal::float3 point_1_ = {};
    metal::float3 N_1_ = {};
    metal::float3 tint_1_ = {};
    metal::float3 localPos_1_ = {};
    metal::float2 uv_1_ = {};
    int kind_1_ = {};
    metal::float4 pixel = {};
    const auto point = varyings.point;
    const auto N = varyings.N;
    const auto tint = varyings.tint;
    const auto localPos = varyings.localPos;
    const auto uv = varyings.uv;
    const auto kind = varyings.kind;
    const auto actorVarying = varyings.actorVarying;
    point_1_ = point;
    N_1_ = N;
    tint_1_ = tint;
    localPos_1_ = localPos;
    uv_1_ = uv;
    kind_1_ = kind;
    actorVarying_1_ = actorVarying;
    main_1_(draw, actors, actorVarying_1_, global, grain_t, grain_s, forest_t, forest_s, ridge_t, ridge_s, occlusion_t, occlusion_s, point_1_, N_1_, tint_1_, localPos_1_, uv_1_, kind_1_, pixel, _buffer_sizes);
    metal::float4 _e203_4 = pixel;
    const auto _tmp = FragmentOutput {_e203_4};
    return main_Output { _tmp.pixel };
}
