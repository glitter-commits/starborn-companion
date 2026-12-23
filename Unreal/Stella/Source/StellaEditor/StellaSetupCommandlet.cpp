#include "StellaSetupCommandlet.h"
#include "StellaAppearanceComponent.h"
#include "StellaCharmComponent.h"
#include "StellaRoom.h"
#include "Animation/AnimBlueprint.h"
#include "Animation/AnimSequence.h"
#include "Animation/Skeleton.h"
#include "Animation/AnimInstance.h"
#include "AssetToolsModule.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "IAssetTools.h"
#include "Factories/AnimBlueprintFactory.h"
#include "Kismet2/KismetEditorUtilities.h"
#include "Kismet2/BlueprintEditorUtils.h"
#include "EdGraph/EdGraph.h"
#include "EdGraph/EdGraphSchema.h"
#include "AnimGraphNode_Root.h"
#include "AnimGraphNode_Slot.h"
#include "AnimGraphNode_SequencePlayer.h"
#include "AnimGraphNode_LinkedInputPose.h"
#include "AnimGraphNode_CopyPoseFromMesh.h"
#include "AnimGraphNode_LocalToComponentSpace.h"
#include "AnimGraphNode_ComponentToLocalSpace.h"
#include "AnimGraphNode_RigidBody.h"
#include "UObject/SavePackage.h"
#include "HAL/FileManager.h"
#include "Engine/BlueprintGeneratedClass.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"

IMPLEMENT_MODULE(FDefaultModuleImpl,StellaEditor)

namespace
{
const FString Folder(TEXT("/Game/Characters/Stella/"));
bool SaveAsset(UObject* Asset)
{
    if (!Asset) return false;
    auto* P=Asset->GetOutermost();
    P->MarkPackageDirty();
    FSavePackageArgs Args;
    Args.TopLevelFlags=RF_Standalone|RF_Public;
    const FString File=FPackageName::LongPackageNameToFilename(P->GetName(),FPackageName::GetAssetPackageExtension());
    IFileManager::Get().MakeDirectory(*FPaths::GetPath(File),true);
    return UPackage::SavePackage(P,Asset,*File,Args);
}
template<class T>
T* Place(UEdGraph* Graph,int32 X)
{
    FGraphNodeCreator<T> Builder(*Graph);
    T* N=Builder.CreateNode();
    N->NodePosX=X;
    Builder.Finalize();
    return N;
}
bool Wire(UEdGraphNode* A,UEdGraphNode* B)
{
    for (auto* Out:A->Pins) if (Out->Direction==EGPD_Output)
        for (auto* In:B->Pins) if (In->Direction==EGPD_Input && Out->PinType.PinSubCategoryObject.Get() &&
            Out->PinType.PinSubCategoryObject==In->PinType.PinSubCategoryObject)
            return A->GetGraph()->GetSchema()->TryCreateConnection(Out,In);
    return false;
}
enum class EGraphKind { Leader, Copy, Post };
bool MakeAnim(USkeleton* Rig,const FString& Name,EGraphKind Kind,UAnimSequence* Idle)
{
    const FString Dir=Folder+TEXT("Animation");
    if (FPackageName::DoesPackageExist(Dir/Name)) return true;
    auto* Factory=NewObject<UAnimBlueprintFactory>();
    Factory->TargetSkeleton=Rig;
    Factory->ParentClass=UAnimInstance::StaticClass();
    auto* BP=Cast<UAnimBlueprint>(FModuleManager::LoadModuleChecked<FAssetToolsModule>("AssetTools").Get().CreateAsset(Name,Dir,UAnimBlueprint::StaticClass(),Factory));
    if (!BP) return false;
    TArray<UEdGraph*> Graphs;
    BP->GetAllGraphs(Graphs);
    UAnimGraphNode_Root* Root=nullptr;
    for (auto* G:Graphs) for (auto* N:G->Nodes)
        if (auto* R=Cast<UAnimGraphNode_Root>(N)) Root=R;
    if (!Root) return false;
    auto* G=Root->GetGraph();
    UEdGraphNode* Source=nullptr;
    if (Kind==EGraphKind::Copy)
    {
        auto* Copy=Place<UAnimGraphNode_CopyPoseFromMesh>(G,-400);
        Copy->Node.bUseAttachedParent=true;
        Copy->Node.bCopyCurves=false;
        Copy->ReconstructNode();
        Source=Copy;
    }
    else
    {
        if (Kind==EGraphKind::Leader)
        {
            auto* Player=Place<UAnimGraphNode_SequencePlayer>(G,-1500);
            Player->Node.SetSequence(Idle);
            Player->Node.SetLoopAnimation(true);
            Player->ReconstructNode();
            auto* Slot=Place<UAnimGraphNode_Slot>(G,-1150);
            Slot->Node.SlotName=TEXT("DefaultSlot");
            Slot->Node.bAlwaysUpdateSourcePose=true;
            if (!Wire(Player,Slot)) return false;
            Source=Slot;
        }
        else Source=Place<UAnimGraphNode_LinkedInputPose>(G,-1150);
        auto* ToComponent=Place<UAnimGraphNode_LocalToComponentSpace>(G,-850);
        auto* Physics=Place<UAnimGraphNode_RigidBody>(G,-610);
        auto* ToLocal=Place<UAnimGraphNode_ComponentToLocalSpace>(G,-300);
        if (!Wire(Source,ToComponent) || !Wire(ToComponent,Physics) || !Wire(Physics,ToLocal)) return false;
        Source=ToLocal;
    }
    if (!Wire(Source,Root)) return false;
    FBlueprintEditorUtils::MarkBlueprintAsStructurallyModified(BP);
    FKismetEditorUtilities::CompileBlueprint(BP);
    return BP->Status!=BS_Error && SaveAsset(BP);
}
}
UStellaSetupCommandlet::UStellaSetupCommandlet()
{
    IsEditor=true;
    IsClient=false;
    IsServer=false;
    LogToConsole=true;
}
int32 UStellaSetupCommandlet::Main(const FString& Params)
{
    const FString DT=Folder+TEXT("DT_StellaVariants");
    if (!FPackageName::DoesPackageExist(DT))
    {
        FString CSV;
        if (!FFileHelper::LoadFileToString(CSV,*(FPaths::ProjectDir()/TEXT("Tools/DT_StellaVariants.csv")))) return 1;
        auto* Table=NewObject<UDataTable>(CreatePackage(*DT),TEXT("DT_StellaVariants"),RF_Public|RF_Standalone);
        Table->RowStruct=FStellaVariantRow::StaticStruct();
        const auto Problems=Table->CreateTableFromCSVString(CSV);
        for (const auto& Message:Problems) UE_LOG(LogTemp,Error,TEXT("%s"),*Message);
        if (!Problems.IsEmpty() || Table->GetRowNames().Num()!=48) return 2;
        FAssetRegistryModule::AssetCreated(Table);
        if (!SaveAsset(Table)) return 3;
    }
    const FString Charms=Folder+TEXT("DT_StellaCharms");
    if (!FPackageName::DoesPackageExist(Charms))
    {
        FString CSV;
        if (!FFileHelper::LoadFileToString(CSV,*(FPaths::ProjectDir()/TEXT("Tools/DT_StellaCharms.csv")))) return 8;
        auto* Table=NewObject<UDataTable>(CreatePackage(*Charms),TEXT("DT_StellaCharms"),RF_Public|RF_Standalone);
        Table->RowStruct=FStellaCharmRow::StaticStruct();
        const auto Problems=Table->CreateTableFromCSVString(CSV);
        for (const auto& Message:Problems) UE_LOG(LogTemp,Error,TEXT("%s"),*Message);
        if (!Problems.IsEmpty() || Table->GetRowNames().Num()!=36) return 9;
        FAssetRegistryModule::AssetCreated(Table);
        if (!SaveAsset(Table)) return 10;
    }
    const FString Robes=Folder+TEXT("DT_StellaRobes");
    if (!FPackageName::DoesPackageExist(Robes))
    {
        FString CSV;
        if (!FFileHelper::LoadFileToString(CSV,*(FPaths::ProjectDir()/TEXT("Tools/DT_StellaRobes.csv")))) return 11;
        auto* Table=NewObject<UDataTable>(CreatePackage(*Robes),TEXT("DT_StellaRobes"),RF_Public|RF_Standalone);
        Table->RowStruct=FStellaRobeRow::StaticStruct();
        const auto Problems=Table->CreateTableFromCSVString(CSV);
        for (const auto& Message:Problems) UE_LOG(LogTemp,Error,TEXT("%s"),*Message);
        if (!Problems.IsEmpty() || Table->GetRowNames().Num()!=12) return 12;
        FAssetRegistryModule::AssetCreated(Table);
        if (!SaveAsset(Table)) return 13;
    }
    const FString Model=Folder+TEXT("BP_Stella");
    if (!FPackageName::DoesPackageExist(Model))
    {
        auto* BP=FKismetEditorUtilities::CreateBlueprint(AStellaModel::StaticClass(),CreatePackage(*Model),TEXT("BP_Stella"),BPTYPE_Normal,UBlueprint::StaticClass(),UBlueprintGeneratedClass::StaticClass());
        if (!BP) return 4;
        FAssetRegistryModule::AssetCreated(BP);
        if (!SaveAsset(BP)) return 5;
    }
    if (FParse::Param(*Params,TEXT("CatalogueOnly"))) return 0;
    auto* Rig=LoadObject<USkeleton>(nullptr,*(Folder+TEXT("SKEL_Stella.SKEL_Stella")));
    auto* Idle=LoadObject<UAnimSequence>(nullptr,*(Folder+TEXT("Animation/A_Stella_Idle.A_Stella_Idle")));
    if (!Rig || !Idle || Idle->GetSkeleton()!=Rig)
    {
        UE_LOG(LogTemp,Error,TEXT("Import SKEL_Stella and Animation/A_Stella_Idle on that skeleton first."));
        return 6;
    }
    return MakeAnim(Rig,TEXT("ABP_Stella"),EGraphKind::Leader,Idle) &&
        MakeAnim(Rig,TEXT("ABP_Stella_CopyPose"),EGraphKind::Copy,Idle) &&
        MakeAnim(Rig,TEXT("ABP_Stella_HeadPhysics"),EGraphKind::Post,Idle) ? 0 : 7;
}
