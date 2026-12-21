#include "StellaCharmComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/AssetManager.h"
#include "Engine/StreamableManager.h"

UStellaCharmComponent::UStellaCharmComponent()
{
    PrimaryComponentTick.bCanEverTick=true;
    PrimaryComponentTick.bStartWithTickEnabled=false;
    PrimaryComponentTick.TickGroup=TG_PostPhysics;
}
FName UStellaCharmComponent::DefaultID(int32 Rising)
{
    return Rising>=0 && Rising<12 ? FName(*FString::Printf(TEXT("%d.0"),Rising)) : NAME_None;
}
const FStellaCharmRow* UStellaCharmComponent::Lookup(FName ID) const
{
    if (ID.IsNone() || !Catalogue || Catalogue->GetRowStruct()!=FStellaCharmRow::StaticStruct()) return nullptr;
    const FString Key=ID.ToString();
    FString A,B;
    if (!Key.Split(TEXT("."),&A,&B) || !A.IsNumeric() || !B.IsNumeric()) return nullptr;
    const int32 Sign=FCString::Atoi(*A), Variant=FCString::Atoi(*B);
    if (Sign<0 || Sign>=12 || Variant<0 || Variant>=3 || Key!=FString::Printf(TEXT("%d.%d"),Sign,Variant)) return nullptr;
    const FName RowKey(*FString::Printf(TEXT("Charm_%02d_%d"),Sign,Variant));
    const auto* Row=Catalogue->FindRow<FStellaCharmRow>(RowKey,TEXT("Stella charms"),false);
    return Row && Row->CharmID==ID && Row->Sign>=0 && Row->Sign<12 && Row->Variant>=0 && Row->Variant<3 &&
        ID==FName(*FString::Printf(TEXT("%d.%d"),Row->Sign,Row->Variant)) ? Row : nullptr;
}
TArray<FName> UStellaCharmComponent::Choices() const
{
    TArray<FName> Result;
    // Mirrors existing Starborn: all 36 charms may be picked, independently of robe purchases.
    for(int32 Sign=0;Sign<12;++Sign) for(int32 Variant=0;Variant<3;++Variant)
    {
        FName ID(*FString::Printf(TEXT("%d.%d"),Sign,Variant));
        if (Lookup(ID)) Result.Add(ID);
    }
    return Result;
}
void UStellaCharmComponent::Cancel()
{
    ++Generation;
    PendingID=NAME_None;
    bInitialLoad=false;
    if (Pending) Pending->CancelHandle();
    Pending.Reset();
}
void UStellaCharmComponent::Bind(UStaticMeshComponent* Mesh,int32 Rising,FName SavedID)
{
    Cancel();
    Display=Mesh;
    WornMesh=nullptr;
    ActiveID=EquippedID=NAME_None;
    if (!Display) { SetComponentTickEnabled(false); return; }
    Display->SetStaticMesh(nullptr);
    Display->SetVisibility(false);
    SetComponentTickEnabled(false);
    Request(Lookup(SavedID) ? SavedID : DefaultID(Rising),true);
}
bool UStellaCharmComponent::Preview(FName ID)
{
    return Request(ID,false);
}
bool UStellaCharmComponent::Request(FName ID,bool Initial)
{
    Cancel();
    const auto* Row=Lookup(ID);
    if (!IsValid(Display) || !Row || Row->Mesh.IsNull()) return false;
    if (ID==ActiveID) return true;
    PendingID=ID;
    bInitialLoad=Initial;
    const auto Path=Row->Mesh.ToSoftObjectPath();
    const uint64 Ticket=Generation;
    if (Row->Mesh.IsValid()) { Finish(Ticket,ID,Path); return ActiveID==ID; }
    auto Handle=UAssetManager::GetStreamableManager().RequestAsyncLoad(Path,
        FStreamableDelegate::CreateUObject(this,&UStellaCharmComponent::Finish,Ticket,ID,Path));
    if (Generation==Ticket && PendingID==ID)
    {
        Pending=Handle;
        if (!Pending) { PendingID=NAME_None; OnPreview.Broadcast(ID,false); return false; }
    }
    return Handle.IsValid();
}
void UStellaCharmComponent::Finish(uint64 Ticket,FName ID,FSoftObjectPath Path)
{
    if (Ticket!=Generation || PendingID!=ID) return;
    const auto Pin=MoveTemp(Pending);
    (void)Pin;
    PendingID=NAME_None;
    const auto* Row=Lookup(ID);
    if (!IsValid(Display) || !Row || Row->Mesh.ToSoftObjectPath()!=Path || !Row->Mesh.IsValid())
    { OnPreview.Broadcast(ID,false); return; }
    Display->EmptyOverrideMaterials();
    Display->SetStaticMesh(Row->Mesh.Get());
    Display->SetVisibility(true);
    ActiveID=ID;
    if (bInitialLoad) { EquippedID=ID; WornMesh=Row->Mesh.Get(); }
    bInitialLoad=false;
    SetComponentTickEnabled(true);
    OnPreview.Broadcast(ID,true);
}
bool UStellaCharmComponent::Equip()
{
    if (!PendingID.IsNone() || ActiveID.IsNone() || !IsValid(Display) || !Display->GetStaticMesh()) return false;
    EquippedID=ActiveID;
    WornMesh=Display->GetStaticMesh();
    OnEquipped.Broadcast(EquippedID);
    return true;
}
void UStellaCharmComponent::Revert()
{
    Cancel();
    if (!IsValid(Display)) return;
    Display->SetStaticMesh(WornMesh);
    Display->SetVisibility(WornMesh!=nullptr);
    ActiveID=EquippedID;
    SetComponentTickEnabled(WornMesh!=nullptr);
}
void UStellaCharmComponent::TickComponent(float Delta,ELevelTick Tick,FActorComponentTickFunction* Fn)
{
    Super::TickComponent(Delta,Tick,Fn);
    if (!IsValid(Display)) return;
    Phase=FMath::Fmod(Phase+Delta*BobHz*2.*PI,2.*PI);
    Yaw=FMath::Fmod(Yaw+Delta*SpinDegreesPerSecond,360.);
    Display->SetRelativeLocationAndRotation(FVector(0,0,BobCm*FMath::Sin(Phase)),FRotator(0,Yaw,0));
}
void UStellaCharmComponent::EndPlay(const EEndPlayReason::Type Reason)
{
    Cancel();
    Super::EndPlay(Reason);
}
