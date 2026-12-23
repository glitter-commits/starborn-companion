#include "StellaRoom.h"
#include "Animation/AnimInstance.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Components/SpotLightComponent.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "Engine/PointLight.h"
#include "Engine/DataTable.h"
#include "Engine/BlueprintGeneratedClass.h"
#include "Components/LightComponent.h"
#include "GameFramework/PlayerController.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Text/STextBlock.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/SBoxPanel.h"
#define LOCTEXT_NAMESPACE "StellaRoom"

AStellaModel::AStellaModel()
{
    BodyMesh=CreateDefaultSubobject<USkeletalMeshComponent>(TEXT("BodyMesh"));
    SetRootComponent(BodyMesh);
    HeadMesh=CreateDefaultSubobject<USkeletalMeshComponent>(TEXT("HeadMesh"));
    HeadMesh->SetupAttachment(BodyMesh);
    for (auto* Part : {BodyMesh.Get(),HeadMesh.Get()})
    {
        Part->SetLightingChannels(true,true,false);
        Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Part->VisibilityBasedAnimTickOption=EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones;
    }
    Appearance=CreateDefaultSubobject<UStellaAppearanceComponent>(TEXT("Appearance"));
    CharmAnchor=CreateDefaultSubobject<USceneComponent>(TEXT("CharmAnchor"));
    CharmAnchor->SetupAttachment(BodyMesh);
    CharmAnchor->SetRelativeLocation(FVector(20,48,90)); // Tune to the rig or attach to a hand socket in BP_Stella.
    CharmMesh=CreateDefaultSubobject<UStaticMeshComponent>(TEXT("CharmMesh"));
    CharmMesh->SetupAttachment(CharmAnchor);
    CharmMesh->SetMobility(EComponentMobility::Movable);
    CharmMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    CharmMesh->SetGenerateOverlapEvents(false);
    CharmMesh->SetCastShadow(false);
    CharmMesh->SetLightingChannels(true,true,false);
    Charms=CreateDefaultSubobject<UStellaCharmComponent>(TEXT("Charms"));
    Rim=CreateDefaultSubobject<USpotLightComponent>(TEXT("StellaRim"));
    Rim->SetupAttachment(BodyMesh);
    Rim->SetMobility(EComponentMobility::Movable);
    Rim->SetLightingChannels(false,true,false);
    Rim->SetRelativeLocation(FVector(-95,72,195));
    Rim->SetRelativeRotation(FVector(95,-72,-47).Rotation());
    Rim->SetInnerConeAngle(23);
    Rim->SetOuterConeAngle(49);
    Rim->SetSourceRadius(24);
    Rim->SetAttenuationRadius(300);
    Rim->SetLightColor(FLinearColor(.82f,.62f,1.f));
    Rim->SetIntensity(1800);
    Rim->SetCastShadows(false);
    Rim->SetIndirectLightingIntensity(0);
}

void AStellaModel::BeginPlay()
{
    Super::BeginPlay();
    // Bootstrap assets load once at room entry. No hard references to individual heads.
    if (!BodyMesh->GetSkeletalMeshAsset())
        BodyMesh->SetSkeletalMeshAsset(LoadObject<USkeletalMesh>(nullptr,TEXT("/Game/Characters/Stella/SK_Stella_Body.SK_Stella_Body")));
    // Use the authored full character only if the separate body has not been imported.
    const FString FullPath(TEXT("/Game/Characters/Stella/SK_Stella_Rigged.SK_Stella_Rigged"));
    auto* Full=BodyMesh->GetSkeletalMeshAsset() ? nullptr : LoadObject<USkeletalMesh>(nullptr,*FullPath,nullptr,LOAD_NoWarn);
    if (!BodyMesh->GetSkeletalMeshAsset() && Full)
        BodyMesh->SetSkeletalMeshAsset(Full);
    const bool bFull=BodyMesh->GetSkeletalMeshAsset() && BodyMesh->GetSkeletalMeshAsset()->GetPathName()==FullPath;
    if (!bFull && !BodyMesh->GetAnimClass())
        BodyMesh->SetAnimInstanceClass(LoadClass<UAnimInstance>(nullptr,TEXT("/Game/Characters/Stella/Animation/ABP_Stella.ABP_Stella_C")));
    if (!Appearance->CopyPoseClass)
        Appearance->CopyPoseClass=LoadClass<UAnimInstance>(nullptr,TEXT("/Game/Characters/Stella/Animation/ABP_Stella_CopyPose.ABP_Stella_CopyPose_C"));
    if (!Appearance->HeadPhysicsClass)
        Appearance->HeadPhysicsClass=LoadClass<UAnimInstance>(nullptr,TEXT("/Game/Characters/Stella/Animation/ABP_Stella_HeadPhysics.ABP_Stella_HeadPhysics_C"));
    if (!Appearance->Variants)
        Appearance->Variants=LoadObject<UDataTable>(nullptr,TEXT("/Game/Characters/Stella/DT_StellaVariants.DT_StellaVariants"));
    if (!Appearance->Robes)
        Appearance->Robes=LoadObject<UDataTable>(nullptr,TEXT("/Game/Characters/Stella/DT_StellaRobes.DT_StellaRobes"));
    if (!Charms->Catalogue)
        Charms->Catalogue=LoadObject<UDataTable>(nullptr,TEXT("/Game/Characters/Stella/DT_StellaCharms.DT_StellaCharms"));
    Charms->Bind(CharmMesh,RisingSign,InitialCharm);
    if (bFull)
    {
        HeadMesh->SetVisibility(false);
        Appearance->BindFullRig(BodyMesh);
    }
    else
    {
        Appearance->BindMeshes(BodyMesh,HeadMesh);
    }
    Appearance->SetInventory(InitialInventory);
    if (!bFull)
    {
        const auto IDs=Appearance->Unlocked();
        const FName MoonDefault=Appearance->DefaultHeadID();
        if (IDs.Contains(InitialVariant)) Appearance->Preview(InitialVariant);
        else if (!MoonDefault.IsNone()) Appearance->Preview(MoonDefault);
        else if (InitialInventory.MoonSign.IsNone() && !IDs.IsEmpty()) Appearance->Preview(IDs[0]);
    }
}

void UStellaWardrobe::ShowInventory(UStellaAppearanceComponent* Model)
{
    if (Appearance) Appearance->OnSwap.RemoveDynamic(this,&UStellaWardrobe::Result);
    Appearance=Model;
    if (Appearance) Appearance->OnSwap.AddUniqueDynamic(this,&UStellaWardrobe::Result);
    Notice=FText::GetEmpty();
    Refresh();
}
void UStellaWardrobe::ShowCharms(UStellaCharmComponent* Model)
{
    if (Charms) Charms->OnPreview.RemoveDynamic(this,&UStellaWardrobe::CharmResult);
    Charms=Model;
    if (Charms) Charms->OnPreview.AddUniqueDynamic(this,&UStellaWardrobe::CharmResult);
    Refresh();
}
void UStellaWardrobe::CharmResult(FName ID,bool Success)
{
    if (bCharmTab) Notice=Success ? FText::GetEmpty() : LOCTEXT("MissingCharm","Charm mesh unavailable.");
}
void UStellaWardrobe::Result(FName ID,bool Success)
{
    if (!bCharmTab && !bRobeTab) Notice=Success ? FText::GetEmpty() : FText::Format(LOCTEXT("Failed","Couldn’t preview {0}. Check the mesh, rig and materials."),FText::FromName(ID));
}
void UStellaWardrobe::Refresh()
{
    if (!List) return;
    List->ClearChildren();
    if (bRobeTab)
    {
        if (!Appearance || !Appearance->Robes) { Notice=LOCTEXT("NoRobes","Robe catalogue unavailable."); return; }
        TArray<FName> IDs=Appearance->UnlockedRobes();
        IDs.Insert(NAME_None,0);
        for (FName ID:IDs)
        {
            const auto* Row=Appearance->LookupRobe(ID);
            const FText Label=Row?Row->DisplayName:LOCTEXT("SunRobe","Sun sign outfit");
            List->AddSlot().AutoHeight().Padding(0,3)
            [ SNew(SButton).Text(Label)
              .ButtonColorAndOpacity_Lambda([this,ID]{return Appearance && ID==Appearance->ActiveRobe ? FSlateColor(FLinearColor(.4f,.19f,.47f)) : FSlateColor(FLinearColor(.105f,.055f,.155f));})
              .OnClicked_Lambda([this,ID]{ Notice=FText::GetEmpty(); if (!Appearance || !Appearance->PreviewRobe(ID)) Notice=LOCTEXT("RobeFailed","Robe unavailable."); return FReply::Handled();}) ];
        }
        return;
    }
    if (bCharmTab)
    {
        if (!Charms || !Charms->Catalogue) { Notice=LOCTEXT("NoCharms","Charm catalogue unavailable."); return; }
        for (FName ID:Charms->Choices())
        {
            const auto* Row=Charms->Lookup(ID);
            if (!Row) continue;
            List->AddSlot().AutoHeight().Padding(0,3)
            [ SNew(SButton).Text(Row->DisplayName)
                .ButtonColorAndOpacity_Lambda([this,ID]{return Charms && ID==Charms->ActiveID ? FSlateColor(FLinearColor(.4f,.19f,.47f)) : FSlateColor(FLinearColor(.105f,.055f,.155f));})
                .OnClicked_Lambda([this,ID]{Notice=FText::GetEmpty(); if (!Charms || !Charms->Preview(ID)) Notice=LOCTEXT("CharmFailed","Charm unavailable."); return FReply::Handled();}) ];
        }
        return;
    }
    if (Appearance && Appearance->bFullRigPreview)
    {
        // Diagnostic controls for the actual exported facial morphs. No fake unlocks/head meshes.
        List->AddSlot().AutoHeight().Padding(0,4)
        [ SNew(STextBlock).Text(LOCTEXT("FaceTest","Stella · face test")) ];
        const TArray<FName> Targets={TEXT("Blink_L"),TEXT("Blink_R"),TEXT("Blink"),TEXT("A"),TEXT("I"),TEXT("U"),TEXT("E"),TEXT("O")};
        for (FName Target:Targets)
        {
            List->AddSlot().AutoHeight().Padding(0,3)
            [ SNew(SButton).Text(FText::FromName(Target))
              .OnClicked_Lambda([this,Targets,Target]{if (Appearance) {for (FName N:Targets) Appearance->Face(N,0); Appearance->Face(Target,1);} return FReply::Handled();}) ];
        }
        List->AddSlot().AutoHeight().Padding(0,6)
        [ SNew(SButton).Text(LOCTEXT("NeutralFace","Neutral face"))
          .OnClicked_Lambda([this,Targets]{if (Appearance) for (FName N:Targets) Appearance->Face(N,0); return FReply::Handled();}) ];
        return;
    }
    if (!Appearance || !Appearance->Variants) { Notice=LOCTEXT("NoTable","Wardrobe catalogue unavailable."); return; }
    for (FName ID : Appearance->Unlocked())
    {
        const auto* Row=Appearance->Lookup(ID);
        if (!Row) continue;
        const auto Colour=Row->PrimaryRobeColour;
        List->AddSlot().AutoHeight().Padding(0,3)
        [ SNew(SButton).ContentPadding(FMargin(10,8))
            .ButtonColorAndOpacity_Lambda([this,ID]{
                return Appearance && ID==Appearance->ActiveID ? FSlateColor(FLinearColor(.4f,.19f,.47f)) : FSlateColor(FLinearColor(.105f,.055f,.155f)); })
            .OnClicked_Lambda([this,ID]{
                Notice=FText::GetEmpty();
                if (!Appearance || !Appearance->Preview(ID)) Notice=LOCTEXT("NoPreview","This look is unavailable.");
                return FReply::Handled(); })
            [ SNew(SHorizontalBox)
                +SHorizontalBox::Slot().AutoWidth().Padding(0,0,10,0)
                [SNew(STextBlock).Text(FText::FromString(TEXT("◆"))).ColorAndOpacity(FSlateColor(Colour))]
                +SHorizontalBox::Slot().FillWidth(1)
                [SNew(STextBlock).Text(Row->DisplayName).ColorAndOpacity(FSlateColor(FLinearColor::White))] ] ];
    }
}
TSharedRef<SWidget> UStellaWardrobe::RebuildWidget()
{
    auto Widget=SNew(SBox).WidthOverride(330).MaxDesiredHeight(680)
    [ SNew(SBorder).Padding(18).BorderBackgroundColor(FLinearColor(.09f,.035f,.13f,.97f))
      [ SNew(SVerticalBox)
        +SVerticalBox::Slot().AutoHeight().Padding(0,0,0,10)
        [SNew(STextBlock).Text(LOCTEXT("Title","Sky & Room   /   Wardrobe")).ColorAndOpacity(FSlateColor(FLinearColor(1,.73f,.31f)))]
        +SVerticalBox::Slot().AutoHeight().Padding(0,0,0,8)
        [ SNew(SHorizontalBox)
          +SHorizontalBox::Slot().FillWidth(1)
          [ SNew(SButton).Text(LOCTEXT("LooksTab","Looks")).OnClicked_Lambda([this]{bCharmTab=false;bRobeTab=false;Notice=FText::GetEmpty();Refresh();return FReply::Handled();}) ]
          +SHorizontalBox::Slot().FillWidth(1)
          [ SNew(SButton).Text(LOCTEXT("CharmsTab","Charms")).OnClicked_Lambda([this]{bCharmTab=true;bRobeTab=false;Notice=FText::GetEmpty();Refresh();return FReply::Handled();}) ]
          +SHorizontalBox::Slot().FillWidth(1)
          [ SNew(SButton).Text(LOCTEXT("RobesTab","Robes")).OnClicked_Lambda([this]{bRobeTab=true;bCharmTab=false;Notice=FText::GetEmpty();Refresh();return FReply::Handled();}) ] ]
        +SVerticalBox::Slot().FillHeight(1)
        [ SNew(SScrollBox) +SScrollBox::Slot()[SAssignNew(List,SVerticalBox)] ]
        +SVerticalBox::Slot().AutoHeight().Padding(0,10)
        [ SNew(STextBlock).AutoWrapText(true).Text_Lambda([this]{
            if (bRobeTab)
            {
                if (!Appearance) return LOCTEXT("NoRobeModel","No Starling selected.");
                if (!Notice.IsEmpty()) return Notice;
                const auto* Row=Appearance->LookupRobe(Appearance->ActiveRobe);
                return Row?Row->Description:LOCTEXT("RobeDefault","Sun sign outfit");
            }
            if (bCharmTab)
            {
                if (!Charms) return LOCTEXT("NoCharmModel","No Starling selected.");
                if (!Charms->PendingID.IsNone()) return LOCTEXT("LoadingCharm","Loading charm…");
                if (!Notice.IsEmpty()) return Notice;
                const auto* Row=Charms->Lookup(Charms->ActiveID);
                return Row ? FText::Format(Charms->ActiveID==Charms->EquippedID ? LOCTEXT("CharmWorn","Wearing {0}") : LOCTEXT("CharmPreview","Previewing {0}"),Row->DisplayName) : LOCTEXT("CharmPrompt","Choose a charm.");
            }
            if (!Appearance) return LOCTEXT("Empty","Choose a Starling.");
            if (Appearance->bFullRigPreview) return LOCTEXT("FullRig","Rig preview. Separate head meshes are required for the wardrobe.");
            if (!Appearance->PendingID.IsNone()) return LOCTEXT("Loading","Loading preview…");
            if (!Notice.IsEmpty()) return Notice;
            const auto* Row=Appearance->Lookup(Appearance->ActiveID);
            if (!Row) return LOCTEXT("None","Choose a look from your Inventory.");
            return FText::Format(Appearance->ActiveID==Appearance->EquippedID ? LOCTEXT("Worn","Wearing {0}") : LOCTEXT("Preview","Previewing {0}"),Row->DisplayName); }) ]
        +SVerticalBox::Slot().AutoHeight()
        [ SNew(SHorizontalBox)
          +SHorizontalBox::Slot().FillWidth(1).Padding(0,0,4,0)
          [ SNew(SButton).Text(LOCTEXT("Back","Revert")).HAlign(HAlign_Center)
            .OnClicked_Lambda([this]{ Notice=FText::GetEmpty(); if (bRobeTab) { if (Appearance) Appearance->RevertRobe(); } else if (bCharmTab) { if (Charms) Charms->Revert(); } else if (Appearance) Appearance->Revert(); return FReply::Handled(); }) ]
          +SHorizontalBox::Slot().FillWidth(1)
          [ SNew(SButton).Text(LOCTEXT("Wear","Wear")).HAlign(HAlign_Center)
            .IsEnabled_Lambda([this]{ return bRobeTab ? (Appearance && Appearance->ActiveRobe!=Appearance->EquippedRobe) : bCharmTab ? (Charms && Charms->PendingID.IsNone() && !Charms->ActiveID.IsNone() && Charms->ActiveID!=Charms->EquippedID) : Appearance && Appearance->PendingID.IsNone() && !Appearance->ActiveID.IsNone() && Appearance->ActiveID!=Appearance->EquippedID; })
            .OnClicked_Lambda([this]{ if (bRobeTab) { if (Appearance) Appearance->EquipRobe(); } else if (bCharmTab) { if (Charms) Charms->Equip(); } else if (Appearance) Appearance->Equip(); return FReply::Handled(); }) ] ]
      ] ];
    Refresh();
    return Widget;
}
void UStellaWardrobe::ReleaseSlateResources(bool Children)
{
    List.Reset();
    Super::ReleaseSlateResources(Children);
}

AStellaGameMode::AStellaGameMode() { DefaultPawnClass=nullptr; }
void AStellaGameMode::BeginPlay()
{
    Super::BeginPlay();
    UWorld* World=GetWorld();
    auto* PC=World->GetFirstPlayerController();
    if (!PC || !PC->IsLocalController()) return;
    UClass* ModelClass=LoadClass<AStellaModel>(nullptr,TEXT("/Game/Characters/Stella/BP_Stella.BP_Stella_C"));
    auto* Stella=World->SpawnActor<AStellaModel>(ModelClass ? ModelClass : AStellaModel::StaticClass(),FVector::ZeroVector,FRotator::ZeroRotator);
    auto* Camera=World->SpawnActor<ACameraActor>(FVector(275,0,114),FRotator(-4,180,0));
    if (!Stella || !Camera) return;
    Camera->GetCameraComponent()->SetFieldOfView(72);
    Camera->GetCameraComponent()->bConstrainAspectRatio=false;
    PC->SetViewTarget(Camera);
    auto* Key=World->SpawnActor<APointLight>(FVector(130,-85,180),FRotator::ZeroRotator);
    if (Key) { Key->GetLightComponent()->SetMobility(EComponentMobility::Movable); Key->GetLightComponent()->SetIntensity(3500); }
    auto* Panel=CreateWidget<UStellaWardrobe>(PC,UStellaWardrobe::StaticClass());
    if (!Panel) return;
    Panel->ShowInventory(Stella->Appearance);
    Panel->ShowCharms(Stella->Charms);
    Panel->AddToViewport();
    Panel->SetAnchorsInViewport(FAnchors(1.f,.5f));
    Panel->SetAlignmentInViewport(FVector2D(1,.5));
    Panel->SetPositionInViewport(FVector2D(-18,0),false);
    Panel->SetDesiredSizeInViewport(FVector2D(330,620));
    PC->bShowMouseCursor=true;
    PC->SetInputMode(FInputModeGameAndUI());
}
#undef LOCTEXT_NAMESPACE
