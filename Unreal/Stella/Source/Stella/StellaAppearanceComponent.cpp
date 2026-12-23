#include "StellaAppearanceComponent.h"
#include "Animation/AnimInstance.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/StreamableManager.h"
#include "Engine/AssetManager.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"

bool FStellaInventory::Allows(const FStellaVariantRow& R) const
{
    switch (R.UnlockCondition)
    {
    case EStellaUnlock::Default: return true;
    case EStellaUnlock::Bazaar: return bOwnsZodiacRobe && !R.Sign.IsNone() &&
        OwnedProductIDs.Contains(FName(*(TEXT("token-") + R.Sign.ToString().ToLower())));
    case EStellaUnlock::Zodiac: return !SunSign.IsNone() && SunSign == R.Sign;
    case EStellaUnlock::Mars: return R.RequiredMilestones >= 1 && R.RequiredMilestones <= 4 &&
        CompletedMarsMilestones >= R.RequiredMilestones;
    default: return false;
    }
}

const FStellaVariantRow* UStellaAppearanceComponent::Lookup(FName ID) const
{
    if (ID.IsNone() || !Variants || Variants->GetRowStruct() != FStellaVariantRow::StaticStruct()) return nullptr;
    const auto* Row = Variants->FindRow<FStellaVariantRow>(ID,TEXT("Stella wardrobe"),false);
    return Row && Row->VariantID == ID ? Row : nullptr;
}

TArray<FName> UStellaAppearanceComponent::Unlocked() const
{
    TArray<FName> Out;
    if (!bFullRigPreview && Variants) for (FName ID : Variants->GetRowNames())
    {
        const auto* R = Lookup(ID);
        if (R && Inventory.Allows(*R)) Out.Add(ID);
    }
    Out.Sort(FNameLexicalLess());
    return Out;
}

FName UStellaAppearanceComponent::DefaultHeadID() const
{
    if (Inventory.MoonSign.IsNone()) return NAME_None;
    for (FName ID : Unlocked())
        if (const auto* R=Lookup(ID); R && R->Sign==Inventory.MoonSign && R->UnlockCondition==EStellaUnlock::Default) return ID;
    return NAME_None;
}

const FStellaRobeRow* UStellaAppearanceComponent::LookupRobe(FName ID) const
{
    if (ID.IsNone() || !Robes || Robes->GetRowStruct()!=FStellaRobeRow::StaticStruct()) return nullptr;
    const auto* Row=Robes->FindRow<FStellaRobeRow>(ID,TEXT("Stella robes"),false);
    return Row && Row->RobeID==ID ? Row : nullptr;
}

bool UStellaAppearanceComponent::AllowsRobe(FName ID) const
{
    return ID.IsNone() || (LookupRobe(ID) && Inventory.bOwnsZodiacRobe &&
        Inventory.OwnedProductIDs.Contains(FName(*(TEXT("token-")+ID.ToString().ToLower()))));
}

TArray<FName> UStellaAppearanceComponent::UnlockedRobes() const
{
    TArray<FName> Out;
    if (Robes) for (FName ID : Robes->GetRowNames()) if (AllowsRobe(ID)) Out.Add(ID);
    return Out;
}

bool UStellaAppearanceComponent::PreviewRobe(FName ID)
{
    if (!IsValid(Body) || !AllowsRobe(ID)) return false;
    ActiveRobe=ID;
    ApplyRobe();
    return true;
}

void UStellaAppearanceComponent::EquipRobe()
{
    if (AllowsRobe(ActiveRobe)) EquippedRobe=ActiveRobe;
}

void UStellaAppearanceComponent::RevertRobe()
{
    PreviewRobe(EquippedRobe);
}

void UStellaAppearanceComponent::ApplyRobe()
{
    if (!IsValid(Body)) return;
    const auto* R=LookupRobe(ActiveRobe.IsNone()?Inventory.SunSign:ActiveRobe);
    if (!R) return;
    for (int32 I=0; I<Body->GetNumMaterials(); ++I)
    {
        auto* M=Cast<UMaterialInstanceDynamic>(Body->GetMaterial(I));
        if (!M || M->GetOuter()!=Body.Get()) M=Body->CreateDynamicMaterialInstance(I);
        if (!M) continue;
        M->SetVectorParameterValue(TEXT("PrimaryRobeColour"),ActiveRobe.IsNone()?R->DefaultSunColour:R->PrimaryRobeColour);
        M->SetVectorParameterValue(TEXT("SecondaryTrimColour"),R->SecondaryTrimColour);
        M->SetVectorParameterValue(TEXT("AccentGlowColour"),R->AccentGlowColour);
        M->SetScalarParameterValue(TEXT("MetallicTrimStrength"),FMath::Clamp(R->MetallicTrimStrength,0.f,1.f));
    }
}

void UStellaAppearanceComponent::Cancel()
{
    ++Generation;
    PendingID = NAME_None;
    if (Pending) Pending->CancelHandle();
    Pending.Reset();
}

void UStellaAppearanceComponent::BindMeshes(USkeletalMeshComponent* BodyMesh, USkeletalMeshComponent* HeadMesh)
{
    Cancel();
    if (Head && Body) Head->RemoveTickPrerequisiteComponent(Body);
    bFullRigPreview=false;
    Body = BodyMesh;
    Head = HeadMesh;
    ActiveID = EquippedID = NAME_None;
    if (!Body || !Head || Body == Head) { Body=nullptr; Head=nullptr; return; }
    Head->AttachToComponent(Body,FAttachmentTransformRules::SnapToTargetIncludingScale);
    Head->AddTickPrerequisiteComponent(Body);
}

void UStellaAppearanceComponent::BindFullRig(USkeletalMeshComponent* Mesh)
{
    Cancel();
    if (Head)
    {
        if (Body) Head->RemoveTickPrerequisiteComponent(Body);
        Head->SetVisibility(false);
    }
    Body=Mesh;
    Head=nullptr;
    ActiveID=EquippedID=NAME_None;
    bFullRigPreview=true;
    if (Body && Body->GetSkeletalMeshAsset())
        for (const auto& Pair:FaceWeights)
            if (Body->GetSkeletalMeshAsset()->FindMorphTarget(Pair.Key))
                Body->SetMorphTarget(Pair.Key,Pair.Value,false);
}
void UStellaAppearanceComponent::SetInventory(const FStellaInventory& Value)
{
    Inventory = Value;
    if (!AllowsRobe(EquippedRobe)) EquippedRobe=NAME_None;
    if (!AllowsRobe(ActiveRobe)) ActiveRobe=EquippedRobe;
    ApplyRobe();
    const auto IDs = Unlocked();
    if (!PendingID.IsNone() && !IDs.Contains(PendingID)) Cancel();
    if (!IDs.Contains(EquippedID)) EquippedID = NAME_None;
    if (!ActiveID.IsNone() && !IDs.Contains(ActiveID))
    {
        if (Head) Head->SetVisibility(false);
        ActiveID = NAME_None;
        if (!IDs.IsEmpty()) Preview(EquippedID.IsNone() ? IDs[0] : EquippedID);
    }
}

bool UStellaAppearanceComponent::Preview(FName ID)
{
    Cancel();
    const auto* R = Lookup(ID);
    if (!IsValid(Body) || !IsValid(Head) || !R || !Inventory.Allows(*R) || R->HeadMesh.IsNull()) return false;
    if (ID == ActiveID) return true;
    PendingID = ID;
    const auto Mesh = R->HeadMesh.ToSoftObjectPath();
    const auto Pattern = R->PatternTexture.ToSoftObjectPath();
    TArray<FSoftObjectPath> Paths{Mesh};
    if (!Pattern.IsNull()) Paths.Add(Pattern);
    const uint64 Ticket = Generation;
    auto Handle = UAssetManager::GetStreamableManager().RequestAsyncLoad(Paths,
        FStreamableDelegate::CreateUObject(this,&UStellaAppearanceComponent::Finish,Ticket,ID,Mesh,Pattern));
    if (Generation == Ticket && PendingID == ID)
    {
        Pending = Handle;
        if (!Handle) { PendingID=NAME_None; OnSwap.Broadcast(ID,false); return false; }
    }
    return Handle.IsValid();
}

namespace
{
bool Compatible(USkeletalMesh* Base, USkeletalMesh* Mesh, bool& Extra)
{
    if (!Base || !Mesh || !Base->GetSkeleton() || Base->GetSkeleton()!=Mesh->GetSkeleton()) return false;
    const auto& A=Base->GetRefSkeleton();
    const auto& B=Mesh->GetRefSkeleton();
    Extra=false;
    if (!A.GetRawBoneNum() || !B.GetRawBoneNum() || A.GetBoneName(0)!=B.GetBoneName(0)) return false;
    for (int32 I=0; I<A.GetRawBoneNum(); ++I)
    {
        const int32 J=B.FindBoneIndex(A.GetBoneName(I));
        if (J==INDEX_NONE || J>=B.GetRawBoneNum()) return false;
        if (I && (J==0 || A.GetBoneName(A.GetParentIndex(I))!=B.GetBoneName(B.GetParentIndex(J)))) return false;
        if (!A.GetRefBonePose()[I].Equals(B.GetRefBonePose()[J],0.001f)) return false;
    }
    Extra=B.GetRawBoneNum()>A.GetRawBoneNum();
    return true;
}

void ApplyColours(USkeletalMeshComponent* Component, const FStellaVariantRow& R)
{
    for (int32 I=0; I<Component->GetNumMaterials(); ++I)
    {
        auto* M=Cast<UMaterialInstanceDynamic>(Component->GetMaterial(I));
        if (!M || M->GetOuter()!=Component) M=Component->CreateDynamicMaterialInstance(I);
        if (!M) continue;
        M->SetVectorParameterValue(TEXT("PrimaryRobeColour"),R.PrimaryRobeColour);
        M->SetVectorParameterValue(TEXT("SecondaryTrimColour"),R.SecondaryTrimColour);
        M->SetVectorParameterValue(TEXT("AccentGlowColour"),R.AccentGlowColour);
        M->SetVectorParameterValue(TEXT("HairTint"),R.HairTint);
        M->SetVectorParameterValue(TEXT("EyeTint"),R.EyeTint);
        M->SetScalarParameterValue(TEXT("MetallicTrimStrength"),FMath::Clamp(R.MetallicTrimStrength,0.f,1.f));
        M->SetScalarParameterValue(TEXT("UsePattern"),R.PatternTexture.IsValid()?1.f:0.f);
        if (auto* T=R.PatternTexture.Get()) M->SetTextureParameterValue(TEXT("PatternTexture"),T);
    }
}
}

void UStellaAppearanceComponent::Finish(uint64 Ticket,FName ID,FSoftObjectPath MeshPath,FSoftObjectPath PatternPath)
{
    if (Ticket!=Generation || PendingID!=ID) return;
    const auto Pin = MoveTemp(Pending);
    (void)Pin; // Keep streamed objects resident through material and pose assignment.
    PendingID=NAME_None;
    const auto* R=Lookup(ID);
    bool Extra=false;
    if (!R || !Inventory.Allows(*R) || !IsValid(Body) || !IsValid(Head) ||
        R->HeadMesh.ToSoftObjectPath()!=MeshPath || R->PatternTexture.ToSoftObjectPath()!=PatternPath ||
        (!PatternPath.IsNull() && !R->PatternTexture.IsValid()) ||
        !Compatible(Body->GetSkeletalMeshAsset(),R->HeadMesh.Get(),Extra) ||
        (Extra && (!CopyPoseClass || !HeadPhysicsClass || !R->HeadMesh.Get()->GetPhysicsAsset())))
    {
        OnSwap.Broadcast(ID,false);
        return;
    }
    // All validation precedes the visible commit. Never reinitialise the body instance.
    Head->SetLeaderPoseComponent(nullptr,true);
    Head->SetAnimInstanceClass(nullptr);
    Head->SetOverridePostProcessAnimBP(nullptr,false);
    Head->SetDisablePostProcessBlueprint(!Extra);
    Head->EmptyOverrideMaterials();
    Head->ClearMorphTargets();
    Head->SetSkeletalMeshAsset(R->HeadMesh.Get());
    if (Extra)
    {
        Head->SetAnimInstanceClass(CopyPoseClass);
        Head->SetOverridePostProcessAnimBP(HeadPhysicsClass,true);
    }
    else Head->SetLeaderPoseComponent(Body,true,false);
    // The body keeps its independent Sun/owned robe, even when a new Moon head is streamed.
    ApplyRobe();
    ApplyColours(Head,*R);
    for (const auto& Pair:FaceWeights)
        if (R->HeadMesh.Get()->FindMorphTarget(Pair.Key)) Head->SetMorphTarget(Pair.Key,Pair.Value,false);
    Head->SetVisibility(true);
    ActiveID=ID;
    if (EquippedID.IsNone()) EquippedID=ID;
    OnSwap.Broadcast(ID,true);
}

void UStellaAppearanceComponent::Face(FName Target,float Weight)
{
    if (Target.IsNone() || !FMath::IsFinite(Weight)) return;
    const float V=FMath::Clamp(Weight,0.f,1.f);
    if (V>0.f) FaceWeights.Add(Target,V);
    else FaceWeights.Remove(Target);
    auto* TargetMesh=bFullRigPreview?Body.Get():Head.Get();
    if (TargetMesh && TargetMesh->GetSkeletalMeshAsset() && TargetMesh->GetSkeletalMeshAsset()->FindMorphTarget(Target))
        TargetMesh->SetMorphTarget(Target,V,true);
}

bool UStellaAppearanceComponent::Equip()
{
    const auto* R=Lookup(ActiveID);
    if (!PendingID.IsNone() || !R || !Inventory.Allows(*R)) return false;
    EquippedID=ActiveID;
    OnEquipped.Broadcast(ActiveID);
    return true;
}

void UStellaAppearanceComponent::Revert()
{
    Cancel();
    if (!EquippedID.IsNone()) Preview(EquippedID);
}
void UStellaAppearanceComponent::EndPlay(const EEndPlayReason::Type Reason)
{
    Cancel();
    Super::EndPlay(Reason);
}
