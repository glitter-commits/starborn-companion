#pragma once
#include "CoreMinimal.h"
#include "Commandlets/Commandlet.h"
#include "StellaSetupCommandlet.generated.h"

UCLASS()
class UStellaSetupCommandlet : public UCommandlet
{
    GENERATED_BODY()
public:
    UStellaSetupCommandlet();
    virtual int32 Main(const FString& Params) override;
};
